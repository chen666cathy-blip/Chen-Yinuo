from torchvision import transforms

def get_transforms(train=False):
    common = [
        transforms.Grayscale(),
        transforms.ToTensor(),
        transforms.Normalize((0.5,), (0.5,))
    ]
    if train:
        aug = [transforms.RandomHorizontalFlip(), transforms.RandomRotation(10)]
        return transforms.Compose(aug + common)
    return transforms.Compose(common)