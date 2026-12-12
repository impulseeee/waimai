# 饭比比 Android 客户端

包名为 `io.github.impulseeee.waimai`，初始版本为 1.0.0，版本号为 1。支持 Android 8.0（API 26）及以上，建议更新 Android 系统 WebView，确保支持现代 JavaScript、WebAssembly 和 Web Worker。

## 安装与使用

从项目的 Releases 下载签名 APK，在安卓设备上点击该文件安装。系统可能要求允许当前浏览器或文件管理器安装应用。请先核对发布来源及文件哈希，安装后可以关闭这项授权。

应用内置网页和中文文字识别模型，首页商品是示例数据。打开「手动比价」输入同款商品，选择一至三张含有「实付」或「合计」的结算截图，或直接填写各平台到手价。核对识别金额与平台后，填入至少两家价格再点击「开始比价」。截图内容和个人优惠可能影响识别结果，请以结算页为准。

## 本地运行原理

- APK 不申请联网、相册或存储权限。系统文件选择器仅授权读取用户选中的图片，不长期持有图片 URI。应用不会保存截图。比价历史、收藏和城市使用当前应用的本地存储，清除应用数据或卸载会删除这些记录。
- `LocalContent.java` 将 `https://appassets.androidplatform.net/index.html` 及同源资源请求映射到 APK 内的 assets。模块、图片、Worker、WASM 和模型都从本地加载。未匹配的请求直接返回 404，禁止从网页任意打开文件或加载外部内容。
- 用户点击三个外卖平台的入口时，Android 通过系统浏览器或关联应用打开对应官网。此时外部应用需要网络。返回键优先关闭弹窗，然后从收藏或历史回到首页。
- APK 使用 `dist-android` 离线版本，不包含开发服务器，也不调用报价 API。网页项目和 Android 安装包的数据存储彼此独立。

## 编译

需要 Linux、Bash、Node.js 24、npm、JDK 17 或 21、zip、Python 3，以及 Android SDK Platform 36 和 Build Tools 36.0.0。可通过 Android Studio SDK Manager 安装，或使用 Android SDK 自带的命令行工具。

```sh
sdkmanager "platforms;android-36" "build-tools;36.0.0"
```

在仓库根目录生成前端离线资源。

```sh
npm ci && npm run build:android
```

脚本会生成 `dist-android/`，无需复制到 Android 源码目录。将 `ANDROID_HOME` 设为 SDK 所在目录，`SIGNING_DIR` 设为仓库外的私有签名目录。该目录应包含 PKCS#12 文件 `release.p12` 和一行密码文件 `password.txt`。别名为 `waimai`，密钥密码与密钥库密码相同。

```sh
export ANDROID_HOME="/path/to/android-sdk"
export SIGNING_DIR="/path/to/private-signing"
bash android/build.sh
```

输出默认为 `android/out/fanbibi-1.0.0.apk`，可通过 `OUTPUT_DIR` 指定其他目录。脚本使用官方 aapt2、D8、zipalign 和 apksigner 工具，检查 APK 签名、对齐、权限声明和所有前端资源的字节内容。

## 签名和更新

**更新已有安装包必须使用原始签名密钥。** 保持包名不变，每次发布时在 `AndroidManifest.xml` 增加 `android:versionCode` 并更新 `android:versionName`。妥善备份密钥库和密码，禁止提交到仓库、构建日志或公开的 Release 附件。

只有打算独立发行新副本时才生成新密钥。不同证书签名的安装包无法相互覆盖安装。下面的命令需要 OpenSSL，请在仓库外设置一个尚不存在的私有目录。

```sh
set -eu
umask 077
export SIGNING_DIR="/path/to/new-signing-directory"
mkdir -m 700 "$SIGNING_DIR"
openssl rand -hex 32 > "$SIGNING_DIR/password.txt"
keytool -genkeypair -storetype PKCS12 -keystore "$SIGNING_DIR/release.p12" \
  -storepass:file "$SIGNING_DIR/password.txt" -keypass:file "$SIGNING_DIR/password.txt" \
  -alias waimai -keyalg RSA -keysize 3072 -sigalg SHA256withRSA \
  -validity 36500 -dname 'CN=Fanbibi Android Release' -noprompt
```

## 检查安装包

使用 Android SDK 核对版本、签名及权限。连接已开启 USB 调试的测试设备后，可用 adb 覆盖安装同签名版本。

```sh
APK=android/out/fanbibi-1.0.0.apk
TOOLS="$ANDROID_HOME/build-tools/36.0.0"
"$TOOLS/apksigner" verify --verbose --print-certs "$APK"
"$TOOLS/aapt2" dump badging "$APK"
"$TOOLS/aapt2" dump permissions "$APK"
"$ANDROID_HOME/platform-tools/adb" install -r "$APK"
```

建议在飞行模式下检查首页及本地比价，尤其是三张图片的多选、金额核对、推荐结果、返回操作和重启后的记录。恢复网络后，再检查三个官网链接能否交由外部应用打开。
