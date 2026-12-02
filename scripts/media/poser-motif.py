"""
Pose un motif de papier peint sur le mur blanc d'une photo de pièce (rendu).

    python3 -I scripts/media/poser-motif.py <piece.png> <motif.jpg> <sortie.jpg> [--hauteur-mur 2.6] [--le 0.6]

1. Mur : zone blanche reliée au haut de l'image (remplissage par proximité de
   couleur) ; les meubles, lampes, tableaux et objets en sont exclus d'eux-mêmes.
2. Motif répété en miroir (pas de raccord visible), à l'échelle : un lé de
   `--le` m de large, le mur faisant environ `--hauteur-mur` m de haut à l'image.
3. Lumière : le motif est multiplié par l'éclairage d'origine du mur (ombres,
   dégradés), puis fondu sur les bords du masque.
"""
import argparse
import json
from pathlib import Path
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def polys_mask(size: tuple[int, int], polygons: list) -> np.ndarray:
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    for poly in polygons:
        d.polygon([tuple(p) for p in poly], fill=255)
    return np.asarray(m, np.float32) / 255.0


def protect_mask(img: np.ndarray, wall: np.ndarray, items: list) -> np.ndarray:
    """Objets à garder devant le mur (lampes, tête de lit, cadres…), tracés une fois par pièce.
    Élément « detail » (plante, bougie) : seul ce qui diffère de la couleur du mur autour est
    protégé, le mur visible entre les feuilles reçoit le motif."""
    h, w, _ = img.shape
    out = np.zeros((h, w), np.float32)
    f = img.astype(np.float32)
    for it in items:
        pts = it["points"] if isinstance(it, dict) else it
        area = polys_mask((w, h), [pts])
        if isinstance(it, dict) and it.get("detail"):
            ring = np.asarray(Image.fromarray((area * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(25)), np.float32) / 255
            ring = (ring > 0.5) & (area < 0.5) & (wall > 0.5)
            ref = np.median(f[ring], axis=0) if ring.any() else np.array([235.0, 230, 222])
            # Objet = plus sombre ou plus coloré que le mur ; une tache de soleil ou le halo
            # d'une lampe (plus clairs) restent du mur.
            lum, sat = f.mean(axis=2), f.max(axis=2) - f.min(axis=2)
            differs = ((lum < ref.mean() - 60) | (sat > (ref.max() - ref.min()) + 30)).astype(np.float32)
            differs = np.asarray(Image.fromarray((differs * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)), np.float32) / 255
            out = np.maximum(out, area * differs)
        else:
            out = np.maximum(out, area)
    return np.asarray(Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255.0


def wall_mask(img: np.ndarray) -> np.ndarray:
    """Masque (0..1) du mur blanc relié au haut de l'image."""
    h, w, _ = img.shape
    # Léger flou : le grain de l'image ne doit pas couper le mur, les vrais bords si.
    f = np.asarray(Image.fromarray(img).filter(ImageFilter.GaussianBlur(1)), np.float32)
    lum = f.mean(axis=2)
    sat = f.max(axis=2) - f.min(axis=2)
    # Candidats : clair et peu saturé. Assez large pour garder le mur éclairé en
    # chaud par les lampes ; ce sont les ruptures de couleur qui arrêtent le mur.
    cand = (lum > 110) & (sat < 75)
    # Remplissage depuis le haut, en suivant des voisins de couleur proche.
    seen = np.zeros((h, w), bool)
    q: deque = deque()
    for x in range(0, w, 4):
        if cand[0, x]:
            q.append((0, x))
            seen[0, x] = True
    while q:
        y, x = q.popleft()
        c = f[y, x]
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and cand[ny, nx]:
                if np.abs(f[ny, nx] - c).max() < 3.2:  # pas de saut de couleur = même surface
                    seen[ny, nx] = True
                    q.append((ny, nx))
    m = Image.fromarray((seen * 255).astype(np.uint8))
    # Nettoyage : boucher les petits trous (texture), puis adoucir le bord.
    m = m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    return np.asarray(m, np.float32) / 255.0


def flatten(pattern: Image.Image) -> Image.Image:
    """Uniformise l'éclairage de la photo du motif (centre plus clair que les bords) :
    sans ça, chaque répétition fait apparaître une bande claire / sombre."""
    a = np.asarray(pattern.convert("RGB"), np.float32)
    radius = max(a.shape[:2]) / 6
    low = np.asarray(pattern.convert("L").filter(ImageFilter.GaussianBlur(radius)), np.float32)
    out = a * (low.mean() / np.clip(low, 1, None))[..., None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def tiled(pattern: Image.Image, w: int, h: int, tile_w: int) -> np.ndarray:
    """Motif répété tel quel, comme des lés posés côte à côte (tile_w px de large)."""
    tile_h = max(1, round(pattern.height * tile_w / pattern.width))
    a = np.asarray(pattern.convert("RGB").resize((tile_w, tile_h), Image.LANCZOS))
    return np.tile(a, (h // tile_h + 2, w // tile_w + 2, 1))[:h, :w].astype(np.float32)


def covered(pattern: Image.Image, box: tuple[int, int, int, int], w: int, h: int) -> np.ndarray:
    """Une seule image qui recouvre le mur (marbres, grands motifs) : aucune répétition."""
    x0, y0, x1, y1 = box
    bw, bh = x1 - x0, y1 - y0
    pw, ph = pattern.size
    k = max(bw / pw, bh / ph)
    im = pattern.convert("RGB").resize((max(bw, round(pw * k)), max(bh, round(ph * k))), Image.LANCZOS)
    left, top = (im.width - bw) // 2, (im.height - bh) // 2
    out = np.zeros((h, w, 3), np.float32)
    out[y0:y1, x0:x1] = np.asarray(im.crop((left, top, left + bw, top + bh)), np.float32)
    return out


def perspective_coeffs(quad: list, w: float, h: float) -> list:
    """Coefficients PIL (sortie → source) qui envoient le rectangle w × h sur le quadrilatère
    du mur dans la photo (coins : haut-gauche, haut-droit, bas-droit, bas-gauche)."""
    src = [(0, 0), (w, 0), (w, h), (0, h)]
    a, b = [], []
    for (x, y), (u, v) in zip(quad, src):
        a.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        a.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        b += [u, v]
    return list(np.linalg.solve(np.array(a, float), np.array(b, float)))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("piece")
    ap.add_argument("motif")
    ap.add_argument("sortie")
    ap.add_argument("--hauteur-mur", type=float, default=2.6, help="hauteur réelle du mur visible (m)")
    ap.add_argument("--le", type=float, default=0.6, help="largeur d'un lé / d'une tuile du motif (m)")
    ap.add_argument("--mode", choices=["repeter", "couvrir"], default="repeter",
                    help="repeter : petits motifs, lambris ; couvrir : marbres et grands motifs")
    ap.add_argument("--masque", help="enregistre aussi le masque du mur (contrôle)")
    args = ap.parse_args()

    room = np.asarray(Image.open(args.piece).convert("RGB"))
    h, w, _ = room.shape
    # Réglages de la pièce (même nom, extension .json) : objets à protéger, hauteur du mur.
    cfg_path = Path(args.piece).with_suffix(".json")
    cfg = json.loads(cfg_path.read_text()) if cfg_path.exists() else {}
    if "hauteur_mur" in cfg and args.hauteur_mur == 2.6:
        args.hauteur_mur = cfg["hauteur_mur"]
    wall = wall_mask(room)
    # Zones de mur à forcer (coins que la détection automatique n'atteint pas).
    f = room.astype(np.float32)
    for it in cfg.get("mur", []):
        pts = it["points"] if isinstance(it, dict) else it
        area = polys_mask((w, h), [pts])
        if isinstance(it, dict) and it.get("detail"):
            # Zone « détaillée » : seul ce qui ressemble à du mur clair est repeint
            # (pieds de meuble, panier, lampadaire restent intacts). « sat » : tolérance
            # de couleur plus large, pour un mur éclairé en chaud par une lampe ; « lum » : mur dans l'ombre.
            tol = it.get("sat", 45)
            area = area * ((f.mean(axis=2) > it.get("lum", 110)) & ((f.max(axis=2) - f.min(axis=2)) < tol))
            area = np.asarray(Image.fromarray((area * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)), np.float32) / 255
        wall = np.maximum(wall, area)
    m = wall * (1 - protect_mask(room, wall, cfg.get("proteger", [])))
    rows = np.where(m.max(axis=1) > 0.5)[0]
    wall_px = (rows.max() - rows.min() + 1) if len(rows) else h
    # Le mur visible s'arrête derrière les meubles : on compte ~70 % de sa hauteur réelle.
    px_per_m = wall_px / (args.hauteur_mur * 0.7)
    motif = flatten(Image.open(args.motif))
    plan = cfg.get("plan")
    if plan:
        # Mur vu de biais : on ne garde que ce mur (pas le plafond ni les murs voisins).
        m = m * polys_mask((w, h), [plan])
        ppm = 400  # résolution du motif « à plat » (px par mètre)
        flat_w = round(cfg.get("longueur_mur", 4.0) * ppm)
        flat_h = round(args.hauteur_mur * ppm)
        if args.mode == "couvrir":
            flat = covered(motif, (0, 0, flat_w, flat_h), flat_w, flat_h)
        else:
            flat = tiled(motif, flat_w, flat_h, round(args.le * ppm))
        warped = Image.fromarray(flat.astype(np.uint8)).transform(
            (w, h), Image.PERSPECTIVE, perspective_coeffs(plan, flat_w, flat_h), Image.BICUBIC
        )
        pat = np.asarray(warped, np.float32)
    elif args.mode == "couvrir":
        ys, xs = np.where(m > 0.5)
        pat = covered(motif, (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1), w, h)
    else:
        pat = tiled(motif, w, h, max(40, round(args.le * px_per_m)))

    # Éclairage d'origine du mur, lissé (garde ombres et dégradés, pas le grain).
    lum = room.astype(np.float32).mean(axis=2)
    ref = np.median(lum[m > 0.5]) if (m > 0.5).any() else 230.0
    shade = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32)
    shade = np.clip(shade / ref, 0.45, 1.15)[..., None]

    out = room.astype(np.float32) * (1 - m[..., None]) + np.clip(pat * shade, 0, 255) * m[..., None]
    Image.fromarray(out.astype(np.uint8)).save(args.sortie, quality=88)
    if args.masque:
        Image.fromarray((m * 255).astype(np.uint8)).save(args.masque)
    print(f"{args.sortie} : mur {int((m > 0.5).mean() * 100)} % de l'image, tuile {round(args.le * px_per_m)} px")


if __name__ == "__main__":
    main()
