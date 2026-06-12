import sys
import os
import cv2
import torch
import numpy as np
from PIL import Image
from PyQt5 import QtWidgets, QtGui
from PyQt5.QtCore import Qt, QTimer
from ui.ui_main import Ui_MainWindow
from pytorch.model import EmotionCNN
from pytorch.utils import get_transforms
EMOTION_LABELS = ['Angry', 'Disgust', 'Fear', 'Happy', 'Sad', 'Surprise', 'Neutral']

DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

class MainWindow(QtWidgets.QMainWindow):
    def __init__(self):
        super().__init__()
        self.ui = Ui_MainWindow()
        self.ui.setupUi(self)

        # 内存保护属性
        self._current_frame = None
        self._qt_img = None

        # 加载人脸检测器
        cascade_file = "haarcascade_frontalface_default.xml"
        cascade_path = os.path.join("cascades", cascade_file)
        if not os.path.isfile(cascade_path):
            QtWidgets.QMessageBox.critical(self, "Error", f"Missing cascade file: {cascade_path}")
            sys.exit(1)
        self.face_cascade = cv2.CascadeClassifier(cascade_path)

        # 加载模型
        self.transform = get_transforms(train=False)
        weights_path = os.path.join('pytorch', 'emotion_cnn.pth')
        self.model = EmotionCNN(num_classes=len(EMOTION_LABELS))
        self.model.load_state_dict(torch.load(weights_path, map_location=DEVICE))
        self.model.to(DEVICE).eval()

        # 摄像头设置
        self.cap = None
        self.timer = QTimer()
        self.timer.timeout.connect(self.update_frame)

        # 按钮绑定
        self.ui.btn_load.clicked.connect(self.load_image)
        self.ui.btn_start.clicked.connect(self.toggle_camera)

    def load_image(self):
        """处理图片加载（修复版）"""
        filepath, _ = QtWidgets.QFileDialog.getOpenFileName(
            self, "Select Image", "", "Image Files (*.png *.jpg *.jpeg)"
        )
        if not filepath:
            return

        try:
            with Image.open(filepath) as img:
                # 创建独立副本
                safe_pixmap = QtGui.QPixmap(filepath).copy()
                self.ui.label_image.setPixmap(safe_pixmap.scaled(
                    200, 200, 
                    Qt.KeepAspectRatio, 
                    Qt.SmoothTransformation
                ))

                # 预处理
                img_gray = img.convert('L')
                if img_gray.size != (48, 48):
                    img_gray = img_gray.resize((48, 48))
                
                # 张量转换
                tensor = self.transform(img_gray)
                if tensor.dim() == 3:
                    tensor = tensor.unsqueeze(0)
                tensor = tensor.to(DEVICE)

                # 模型推理
                with torch.no_grad():
                    out = self.model(tensor)
                    probs = torch.softmax(out, dim=1).cpu().numpy()[0]

                # 结果显示
                idx = np.argmax(probs)
                emotion = EMOTION_LABELS[idx]
                conf = probs[idx]
                self.ui.label_result.setText(f"Emotion: {emotion}   Confidence: {conf:.1%}")

        except Exception as e:
            QtWidgets.QMessageBox.critical(
                self, "Error",
                f"Image processing failed: {str(e)}\n"
                "Possible causes:\n1. Invalid image\n2. No face detected"
            )

    def toggle_camera(self):
        """摄像头开关（保持不变）"""
        if self.cap is None:
            self.cap = cv2.VideoCapture(0)
            if not self.cap.isOpened():
                QtWidgets.QMessageBox.warning(self, "Error", "Camera not available")
                return
            self.ui.btn_start.setText("Stop")
            self.timer.start(30)
        else:
            self.timer.stop()
            self.cap.release()
            self.cap = None
            self.ui.btn_start.setText("Start")
            self.ui.label_camera.clear()

    def update_frame(self):
        """摄像头帧处理（保持不变）"""
        ret, frame = self.cap.read()
        if not ret:
            return

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        faces = self.face_cascade.detectMultiScale(gray, 1.3, 5)

        for (x, y, w, h) in faces:
            face = Image.fromarray(gray[y:y+h, x:x+w]).resize((48,48))
            tensor = self.transform(face).unsqueeze(0).to(DEVICE)
            with torch.no_grad():
                out = self.model(tensor)
                probs = torch.softmax(out, dim=1).cpu().numpy()[0]
            idx = np.argmax(probs)
            emotion = EMOTION_LABELS[idx]
            conf = probs[idx]

            # 绘制检测框（保持原有显示问题）
            cv2.rectangle(frame, (x, y), (x+w, y+h), (0,255,0), 2)
            text = f"{emotion} {conf:.0%}"
            cv2.putText(frame, text, (x, y-10),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0,255,0), 2)

        # 显示处理
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        self._current_frame = rgb.copy()
        h, w, ch = self._current_frame.shape
        bytes_per_line = ch * w
        qp = QtGui.QImage(
            self._current_frame.data, 
            w, h, bytes_per_line,
            QtGui.QImage.Format_RGB888
        )
        self._qt_img = qp
        self.ui.label_camera.setPixmap(
            QtGui.QPixmap.fromImage(self._qt_img).scaled(
                self.ui.label_camera.width(),
                self.ui.label_camera.height(),
                Qt.KeepAspectRatio
            )
        )

if __name__ == "__main__":
    app = QtWidgets.QApplication(sys.argv)
    window = MainWindow()
    window.show()
    sys.exit(app.exec_())

