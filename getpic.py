import os
import csv
import numpy as np
from PIL import Image

# 创建文件夹
for folder in ['train', 'val', 'test']:
    for emotion in range(7):
        path = os.path.join('dataset', folder, str(emotion))
        os.makedirs(path, exist_ok=True)

# 将像素字符串转换为 48×48 NumPy 数组
def convert_pixels(pixels):
    return np.array([int(p) for p in pixels.split()], dtype=np.uint8).reshape(48, 48)

# 读取 CSV 并保存图像
with open(r'D:\\face-recognision\\dataset\\fer2013.csv', 'r', encoding='utf-8') as f:
    reader = csv.reader(f)
    next(reader)  # 跳过标题行
    for i, row in enumerate(reader):
        emotion, pixels, usage = row[0], row[1], row[2]
        img_array = convert_pixels(pixels)
        img = Image.fromarray(img_array)
        # 根据 Usage 字段分类存储
        if usage == 'Training':
            folder = 'train'
        elif usage == 'PublicTest':
            folder = 'val'
        else:
            folder = 'test'
        save_path = os.path.join('dataset', folder, emotion, f"{i}.png")
        img.save(save_path)
print("数据转换完成！")