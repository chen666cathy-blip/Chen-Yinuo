# train.py
import os
import torch
from torch.utils.data import DataLoader
from torchvision.datasets import ImageFolder
from utils import get_transforms
from model import EmotionCNN

# 数据加载器
train_ds = ImageFolder(os.path.join('dataset','train'), transform=get_transforms(train=True))
val_ds   = ImageFolder(os.path.join('dataset','val'), transform=get_transforms())
train_loader = DataLoader(train_ds, batch_size=64, shuffle=True)
val_loader   = DataLoader(val_ds, batch_size=64)

device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
model = EmotionCNN().to(device)
loss_fn = torch.nn.CrossEntropyLoss()
optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)

# 训练循环
for epoch in range(1, 21):
    model.train()
    total_loss = 0
    for imgs, labels in train_loader:
        imgs, labels = imgs.to(device), labels.to(device)
        preds = model(imgs)
        loss = loss_fn(preds, labels)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        total_loss += loss.item()
    print(f"Epoch {epoch}, 损失={total_loss/len(train_loader):.4f}")

    # 验证
    model.eval()
    correct = total = 0
    with torch.no_grad():
        for imgs, labels in val_loader:
            imgs, labels = imgs.to(device), labels.to(device)
            preds = model(imgs).argmax(1)
            correct += (preds == labels).sum().item()
            total += labels.size(0)
    print(f"验证准确率={correct/total:.4f}\n")

# 保存模型
torch.save(model.state_dict(), 'emotion_cnn.pth')