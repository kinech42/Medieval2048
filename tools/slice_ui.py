import os
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import label, binary_dilation

def remove_magenta_despill(img_rgba):
    data = np.array(img_rgba, dtype=np.float32)
    r, g, b, a = data[:, :, 0], data[:, :, 1], data[:, :, 2], data[:, :, 3]

    # Вычисляем степень "розовости" (избыток красного и синего над зелёным)
    magenta_strength = np.minimum(r, b) - g
    
    # Прозрачность: чем сильнее маджента, тем прозрачнее пиксель
    alpha = np.clip(255.0 - magenta_strength * 1.45, 0, 255)
    
    # Despill: убираем розовый оттенок с полупрозрачных краёв (золотое свечение, тени)
    mask = magenta_strength > 0
    r[mask] = np.clip(r[mask] - magenta_strength[mask] * 0.85, 0, 255)
    b[mask] = np.clip(b[mask] - magenta_strength[mask] * 0.85, 0, 255)

    result = np.stack([r, g, b, alpha], axis=-1).astype(np.uint8)
    return Image.fromarray(result, "RGBA")

def slice_sheet(input_path, output_dir, min_size=18, merge_radius=1):
    os.makedirs(output_dir, exist_ok=True)
    base_name = os.path.splitext(os.path.basename(input_path))[0]
    
    img = Image.open(input_path).convert("RGBA")
    clean_img = remove_magenta_despill(img)
    arr = np.array(clean_img)

    # Маска непрозрачных пикселей
    opaque = arr[:, :, 3] > 65
    
    # Склеиваем близкие детали одной иконки (блики, мелкие камни)
    structure = np.ones((merge_radius * 2 + 1, merge_radius * 2 + 1))
    merged_mask = binary_dilation(opaque, structure=structure)
    
    labeled, num_features = label(merged_mask)
    saved = 0

    for i in range(1, num_features + 1):
        ys, xs = np.where(labeled == i)
        if len(xs) == 0 or len(ys) == 0:
            continue
        
        x1, x2 = xs.min(), xs.max() + 1
        y1, y2 = ys.min(), ys.max() + 1
        
        # Игнорируем случайные пылинки
        if (x2 - x1) < min_size or (y2 - y1) < min_size:
            continue
            
        crop = clean_img.crop((x1, y1, x2, y2))
        # Точная обрезка по реальному альфа-каналу с запасом 2px
        bbox = crop.getbbox()
        if bbox:
            pad = 2
            bx1 = max(0, bbox[0] - pad)
            by1 = max(0, bbox[1] - pad)
            bx2 = min(crop.width, bbox[2] + pad)
            by2 = min(crop.height, bbox[3] + pad)
            crop = crop.crop((bx1, by1, bx2, by2))

        saved += 1
        out_path = os.path.join(output_dir, f"{base_name}_{saved:02d}.png")
        crop.save(out_path)
        print(f"Сохранено: {out_path} ({crop.width}x{crop.height})")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Использование: python slice_ui.py путь_к_листу.png [папка_вывода]")
    else:
        in_file = sys.argv[1]
        out_folder = sys.argv[2] if len(sys.argv) > 2 else "sliced_ui"
        slice_sheet(in_file, out_folder)
