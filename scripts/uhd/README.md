# 无锡学院 · 明湖四时 4K 版

本版从本机 dist/wuxi-university-sandbox.html 拍摄，横竖版分别使用 3840×2160 与 2160×3840 像素的 WebGL 画布。日景 60 帧每秒，片长 54 秒，每版 3,240 帧。保留了原工程和先前的 1080p 版。

## 时间线

- 0 至 19.5 秒使用一条连续相机轨迹。镜头从校园南侧下降，越过校名墙，沿中轴升高后掠过滨江大礼堂，最后贴着明湖飞向图书馆。原来 3.5 秒处的切换已去掉。
- 晴朗转落樱、细雨、雷阵雨、薄雾、飘雪，最后回到晴天。约 20 秒有一次云闪。镜头间推进天气时钟，使引擎自带的云闪落在该时间点。
- 30 至 41 秒展示校园全貌、京沪高铁与无锡东站。
- 41 至 54 秒从校内拉远到锡东新城。校园名称从 42.02 秒开始出现，校内外标注从 48.32 秒开始出现。竖版两组分别有 8 和 11 个名称，横版有 10 和 12 个名称。字幕固定在两种画幅各自的排版位置，引线按楼宇和地标的模型坐标投影。位置和高度沿用沙盘的实测及估算数据。

## 素材与制作

网页由本机回环地址提供，原始内容来自离线单文件。仅在拍摄窗口细分远景地面，调整近裁面并隐藏误入体育场的树木。片尾校界和路网使用工程数据。外景来源沿用原工程的 OpenStreetMap contributors（ODbL）和 Esri。后期加入调色、地标与天气图标。主字使用 Noto Serif SC，英文使用 Times New Roman，说明使用微软雅黑。音轨由本地脚本合成。

## 复拍

在工程根目录运行。需要支持 WebGL 的 Chromium、Node.js 和 Playwright。环境变量 CAMPUS_CHROMIUM 指向浏览器可执行文件。Python 依赖为 numpy、scipy、opencv-python、Pillow 和 imageio-ffmpeg。编码使用 NVIDIA NVENC，字体取自 Windows Fonts。

每条命令用默认参数处理横版。再给拍摄、剪辑、剧照及校验命令加上 portrait 参数处理竖版。配乐共用一份。原始帧位于 .build/uhd 下，已经拍好时可跳过拍摄步骤。重新运行会更新同名文件。

~~~powershell
node scripts/uhd/shoot.cjs
node scripts/uhd/shoot.cjs portrait
python scripts/uhd/music.py
python scripts/uhd/edit.py render
python scripts/uhd/edit.py render portrait
python scripts/uhd/stills.py
python scripts/uhd/stills.py portrait
python scripts/uhd/check.py
python scripts/uhd/check.py portrait
python scripts/uhd/check_labels.py
python scripts/uhd/check_labels.py portrait
~~~

成片和海报输出到 review/无锡学院·明湖四时-4K。check.py 解码全片，核对帧数、尺寸、日景和天气状态。check_labels.py 检查文字范围、标签间距和引线端点。原片为 H.264 和 AAC，额外的 HEVC 竖版沿用原片音轨和分辨率。
