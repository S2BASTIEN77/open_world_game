import json
import math
import random
import sys
from pathlib import Path

import pygame


WIDTH, HEIGHT = 960, 540
TILE = 32
WORLD_W, WORLD_H = 96, 96
FPS = 60
SAVE_FILE = Path(__file__).with_name("save.json")


def hash2(x, y):
    value = (x * 374761393 + y * 668265263) & 0xFFFFFFFF
    value = (value ^ (value >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((value ^ (value >> 16)) & 0xFFFFFFFF) / 4294967295


def world_tile(x, y):
    if x < 0 or y < 0 or x >= WORLD_W or y >= WORLD_H:
        return "water"
    water = abs(hash2(x, y) - 0.5)
    ridge = math.sin(x * 0.16) + math.cos(y * 0.13)
    if ridge + hash2(x + 100, y - 70) * 1.4 < -1.55:
        return "water"
    if water < 0.055 and ridge < -0.2:
        return "water"
    if hash2(x * 3, y * 3) > 0.86:
        return "stone"
    if hash2(x + 50, y + 50) > 0.69:
        return "forest"
    return "grass"


def blocked(x, y):
    tx, ty = int(x // TILE), int(y // TILE)
    return world_tile(tx, ty) in ("water", "stone")


class Fairy:
    def __init__(self, x, y):
        self.pos = pygame.Vector2(x, y)
        self.speed = 210

    def update(self, dt):
        keys = pygame.key.get_pressed()
        direction = pygame.Vector2(
            (keys[pygame.K_d] or keys[pygame.K_RIGHT]) -
            (keys[pygame.K_a] or keys[pygame.K_LEFT]),
            (keys[pygame.K_s] or keys[pygame.K_DOWN]) -
            (keys[pygame.K_w] or keys[pygame.K_UP]),
        )
        if direction.length_squared():
            direction.normalize_ip()
            step = direction * self.speed * dt
            if not blocked(self.pos.x + step.x, self.pos.y):
                self.pos.x += step.x
            if not blocked(self.pos.x, self.pos.y + step.y):
                self.pos.y += step.y
            self.pos.x = max(TILE / 2, min(WORLD_W * TILE - TILE / 2, self.pos.x))
            self.pos.y = max(TILE / 2, min(WORLD_H * TILE - TILE / 2, self.pos.y))


class Crystal:
    def __init__(self, x, y):
        self.pos = pygame.Vector2(x, y)
        self.collected = False


class NPC:
    def __init__(self, name, x, y, color):
        self.name = name
        self.pos = pygame.Vector2(x, y)
        self.color = color
        self.phase = random.random() * math.tau

    def update(self, t):
        self.pos.y += math.sin(t * 0.8 + self.phase) * 0.08


class Game:
    def __init__(self):
        pygame.init()
        pygame.display.set_caption("Monde des Fees")
        self.screen = pygame.display.set_mode((WIDTH, HEIGHT))
        self.clock = pygame.time.Clock()
        self.font = pygame.font.Font(None, 28)
        self.small = pygame.font.Font(None, 21)
        self.player = Fairy(48 * TILE, 48 * TILE)
        self.camera = pygame.Vector2(self.player.pos)
        self.crystals = [
            Crystal(23 * TILE, 24 * TILE),
            Crystal(58 * TILE, 18 * TILE),
            Crystal(72 * TILE, 67 * TILE),
            Crystal(31 * TILE, 75 * TILE),
            Crystal(82 * TILE, 38 * TILE),
        ]
        self.npcs = [
            NPC("Luma", 45 * TILE, 46 * TILE, (255, 180, 220)),
            NPC("Bramble", 65 * TILE, 56 * TILE, (135, 245, 170)),
            NPC("Ondine", 26 * TILE, 51 * TILE, (150, 210, 255)),
        ]
        self.message = "Retrouve les 5 cristaux lunaires."
        self.message_timer = 8
        self.running = True

    def set_message(self, text, duration=4):
        self.message = text
        self.message_timer = duration

    def save(self):
        data = {
            "player": [self.player.pos.x, self.player.pos.y],
            "crystals": [crystal.collected for crystal in self.crystals],
        }
        SAVE_FILE.write_text(json.dumps(data), encoding="utf-8")
        self.set_message("Progression sauvegardee.")

    def load(self):
        if not SAVE_FILE.exists():
            self.set_message("Aucune sauvegarde trouvee.")
            return
        data = json.loads(SAVE_FILE.read_text(encoding="utf-8"))
        self.player.pos = pygame.Vector2(*data["player"])
        for crystal, collected in zip(self.crystals, data["crystals"]):
            crystal.collected = collected
        self.set_message("Progression chargee.")

    def handle_events(self):
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                self.running = False
            elif event.type == pygame.KEYDOWN:
                if event.key == pygame.K_ESCAPE:
                    self.running = False
                elif event.key == pygame.K_F5:
                    self.save()
                elif event.key == pygame.K_F9:
                    self.load()
                elif event.key == pygame.K_e:
                    self.interact()

    def interact(self):
        for npc in self.npcs:
            if self.player.pos.distance_to(npc.pos) < 68:
                remaining = sum(not crystal.collected for crystal in self.crystals)
                if remaining:
                    self.set_message(
                        f"{npc.name}: il reste {remaining} cristal{'ux' if remaining > 1 else ''} a trouver."
                    )
                else:
                    self.set_message(f"{npc.name}: le Royaume des Fees brille a nouveau!")
                return
        self.set_message("Personne a proximite.")

    def collect_crystals(self):
        remaining = []
        for crystal in self.crystals:
            if not crystal.collected and self.player.pos.distance_to(crystal.pos) < 42:
                crystal.collected = True
                remaining.append(crystal)
        if remaining:
            left = sum(not crystal.collected for crystal in self.crystals)
            self.set_message("Cristal lunaire capture!" if left else "La lumiere est restauree!")

    def update(self, dt):
        t = pygame.time.get_ticks() / 1000
        self.player.update(dt)
        self.collect_crystals()
        for npc in self.npcs:
            npc.update(t)
        target = self.player.pos
        self.camera += (target - self.camera) * min(1, dt * 5)
        self.message_timer -= dt

    def draw_tile(self, tx, ty, cam_x, cam_y):
        x = tx * TILE - cam_x
        y = ty * TILE - cam_y
        if x < -TILE or y < -TILE or x > WIDTH or y > HEIGHT:
            return
        tile = world_tile(tx, ty)
        if tile == "water":
            color = (70, 142, 190)
        elif tile == "stone":
            color = (118, 135, 128)
        elif tile == "forest":
            color = (78, 145, 95)
        else:
            color = (126, 181, 99)
        pygame.draw.rect(self.screen, color, (x, y, TILE, TILE))

        seed = hash2(tx, ty)
        if tile == "grass" and seed > 0.82:
            pygame.draw.circle(self.screen, (245, 215, 100), (int(x + 8), int(y + 10)), 2)
            pygame.draw.circle(self.screen, (255, 245, 170), (int(x + 8), int(y + 10)), 1)
        elif tile == "forest":
            pygame.draw.circle(self.screen, (49, 105, 69), (int(x + 16), int(y + 15)), 10)
            pygame.draw.circle(self.screen, (91, 166, 91), (int(x + 12), int(y + 12)), 6)
        elif tile == "stone":
            pygame.draw.polygon(
                self.screen, (156, 167, 158),
                [(x + 8, y + 23), (x + 13, y + 10), (x + 23, y + 14), (x + 25, y + 23)]
            )

    def draw_world(self):
        cam_x = int(self.camera.x - WIDTH / 2)
        cam_y = int(self.camera.y - HEIGHT / 2)
        start_x = max(0, cam_x // TILE - 1)
        start_y = max(0, cam_y // TILE - 1)
        end_x = min(WORLD_W, (cam_x + WIDTH) // TILE + 2)
        end_y = min(WORLD_H, (cam_y + HEIGHT) // TILE + 2)

        for ty in range(start_y, end_y):
            for tx in range(start_x, end_x):
                self.draw_tile(tx, ty, cam_x, cam_y)

        for crystal in self.crystals:
            if crystal.collected:
                continue
            sx = crystal.pos.x - cam_x
            sy = crystal.pos.y - cam_y
            pulse = 3 + int(math.sin(pygame.time.get_ticks() / 180) * 2)
            pygame.draw.circle(self.screen, (255, 220, 250), (int(sx), int(sy)), pulse + 5)
            pygame.draw.circle(self.screen, (200, 130, 255), (int(sx), int(sy)), pulse)

        for npc in self.npcs:
            sx = npc.pos.x - cam_x
            sy = npc.pos.y - cam_y
            pygame.draw.circle(self.screen, npc.color, (int(sx), int(sy)), 11)
            pygame.draw.circle(self.screen, (255, 255, 255), (int(sx), int(sy)), 4)

        px = self.player.pos.x - cam_x
        py = self.player.pos.y - cam_y
        pygame.draw.circle(self.screen, (255, 255, 255), (int(px), int(py)), 16)
        pygame.draw.circle(self.screen, (170, 120, 230), (int(px), int(py)), 12)
        pygame.draw.circle(self.screen, (255, 225, 170), (int(px - 5), int(py - 3)), 4)

        nearest = min(
            (npc for npc in self.npcs),
            key=lambda npc: npc.pos.distance_to(self.player.pos),
            default=None,
        )
        if nearest and nearest.pos.distance_to(self.player.pos) < 68:
            sx = nearest.pos.x - cam_x
            sy = nearest.pos.y - cam_y - 24
            label = self.small.render("E - parler", True, (255, 255, 255))
            rect = label.get_rect(center=(sx, sy))
            pygame.draw.rect(self.screen, (45, 55, 70), rect.inflate(10, 6), border_radius=5)
            self.screen.blit(label, rect)

    def draw_hud(self):
        panel = pygame.Surface((270, 72), pygame.SRCALPHA)
        panel.fill((32, 40, 58, 210))
        self.screen.blit(panel, (12, 12))
        collected = sum(crystal.collected for crystal in self.crystals)
        title = self.font.render("Cristaux lunaires", True, (255, 220, 160))
        count = self.font.render(f"{collected} / {len(self.crystals)}", True, (255, 255, 255))
        self.screen.blit(title, (24, 20))
        self.screen.blit(count, (24, 48))

        if self.message_timer > 0:
            text = self.small.render(self.message, True, (255, 255, 255))
            rect = text.get_rect(center=(WIDTH // 2, HEIGHT - 28))
            pygame.draw.rect(self.screen, (45, 55, 70), rect.inflate(24, 12), border_radius=8)
            self.screen.blit(text, rect)

        controls = self.small.render("ZQSD / Fleches  E: parler  F5: sauver  F9: charger", True, (210, 220, 230))
        self.screen.blit(controls, (WIDTH - controls.get_width() - 12, HEIGHT - 24))

    def draw_minimap(self):
        size = 130
        x0, y0 = WIDTH - size - 12, 12
        pygame.draw.rect(self.screen, (25, 35, 48), (x0 - 3, y0 - 3, size + 6, size + 6), border_radius=5)
        step = size // WORLD_W
        for ty in range(WORLD_H):
            for tx in range(WORLD_W):
                if world_tile(tx, ty) == "water":
                    color = (75, 125, 155)
                elif world_tile(tx, ty) == "forest":
                    color = (74, 125, 82)
                else:
                    color = (115, 155, 95)
                pygame.draw.rect(self.screen, color, (x0 + tx * step, y0 + ty * step, step + 1, step + 1))
        px = x0 + int(self.player.pos.x / TILE * step)
        py = y0 + int(self.player.pos.y / TILE * step)
        pygame.draw.circle(self.screen, (255, 255, 255), (px, py), 3)

    def run(self):
        while self.running:
            dt = min(self.clock.tick(FPS) / 1000, 0.05)
            self.handle_events()
            self.update(dt)
            self.draw_world()
            self.draw_hud()
            self.draw_minimap()
            pygame.display.flip()
        pygame.quit()


if __name__ == "__main__":
    try:
        Game().run()
    except KeyboardInterrupt:
        pygame.quit()
