#!/bin/bash
# build-android-local.sh — 在这台 Linux VM 上本地打包观易 Android 测试 APK（可侧载）
#
# 做什么：
#   1. 把 JDK 17（Temurin）和 Android SDK 组件下载/解压到 ~/workspace/tools/（幂等，已存在则跳过）
#      SDK 组件不用 sdkmanager（本机 Java 走 egress 代理时 CONNECT 隧道会失败），
#      改用 curl 从 dl.google.com 拉官方 zip 手工布局，licenses 写官方哈希文件。
#   2. 给 Gradle 生成 ~/.gradle/gradle.properties 代理配置（从当前环境 https_proxy 现读现写，
#      本脚本不保存任何密钥；没有代理环境时跳过）。
#   3. expo prebuild（android 目录不存在时）+ ./gradlew assembleRelease
#      release 默认用模板自带的 debug.keystore 签名（仅供侧载测试，不是正式发布签名）。
#      若产出未签名 APK，脚本会 zipalign + apksigner 用 debug key 补签。
#   4. 产物复制到 ~/workspace/projects/yijing-app/builds/guanyi-test.apk 并用 aapt/apksigner 验证。
#
# 用法：bash ops/build-android-local.sh
#
# 前置条件（2026-12-05 实测卡点）：本机 Muse 权限里「Direct network protocols /
# other_tcp」默认是 Deny，Java 进程的本地 TCP 连接会被运行时拦截并回一段
# "muse: Other TCP connections is turned off for this assistant..." 的文本。
# Gradle 客户端与 daemon 之间正是走 127.0.0.1 TCP 通信，被拦截后客户端报
# "Could not receive a message from the daemon" / "Unexpected type tag 109"（109='m'）。
# 跑本脚本前，先让 Camila 在 Muse 设置 -> Permissions -> Direct network protocols
# 把 other_tcp 从 Deny 改成 Ask（或 Allow），否则构建必卡在 Gradle daemon 这一步。
# 注意：内存紧张时 gradle.properties 里 org.gradle.jvmargs 已限制 2GB 堆；不要同时跑其他大构建。
set -euo pipefail

PROJECT_ROOT="$HOME/workspace/projects/yijing-app"
MOBILE_DIR="$PROJECT_ROOT/apps/mobile"
TOOLS="$HOME/workspace/tools"
export JAVA_HOME="$TOOLS/jdk17"
# Gradle 默认把 GRADLE_USER_HOME 放在 passwd 的 home（/root），不是 $HOME；
# 显式指到 $HOME/.gradle，第 3 步生成的代理配置才会被读到。
export GRADLE_USER_HOME="$HOME/.gradle"
export ANDROID_HOME="$TOOLS/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/35.0.0:$PATH"
DL="$TOOLS/downloads"
mkdir -p "$DL"

# ---------- 1. JDK 17 ----------
if [ ! -x "$JAVA_HOME/bin/java" ]; then
  echo "==> 下载 Temurin JDK 17"
  curl -fsSL -o "$DL/jdk17.tar.gz" "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse"
  mkdir -p "$JAVA_HOME"
  tar -xzf "$DL/jdk17.tar.gz" -C "$JAVA_HOME" --strip-components=1
fi
"$JAVA_HOME/bin/java" -version

# ---------- 2. Android SDK 组件（curl 手工布局） ----------
# 注意：本机 /tmp 是 512MB 的 tmpfs，解压 NDK（2.1GB）必须走 $TOOLS/.staging（主磁盘）。
sdk_zip() { # $1=zip 文件名 $2=下载 URL
  if [ ! -f "$DL/$1" ]; then
    echo "==> 下载 $1"
    curl -fsSL -o "$DL/$1" "$2"
  fi
}
sdk_zip cmdline-tools.zip   "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
sdk_zip platform-tools.zip  "https://dl.google.com/android/repository/platform-tools_r37.0.3-linux.zip"
sdk_zip build-tools35.zip   "https://dl.google.com/android/repository/build-tools_r35_linux.zip"
sdk_zip platform35.zip      "https://dl.google.com/android/repository/platform-35_r02.zip"
sdk_zip cmake3221.zip       "https://dl.google.com/android/repository/cmake-3.22.1-linux.zip"
sdk_zip ndk-r26b.zip        "https://dl.google.com/android/repository/android-ndk-r26b-linux.zip"

if [ ! -d "$ANDROID_HOME/cmdline-tools/latest" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools/latest"
  unzip -q -o "$DL/cmdline-tools.zip" -d "$TOOLS/.staging/cmdtools"
  cp -r "$TOOLS/.staging/cmdtools"/cmdline-tools/* "$ANDROID_HOME/cmdline-tools/latest/"
  rm -rf "$TOOLS/.staging/cmdtools"
fi
[ -d "$ANDROID_HOME/platform-tools" ]      || unzip -q -o "$DL/platform-tools.zip" -d "$ANDROID_HOME"
if [ ! -d "$ANDROID_HOME/build-tools/35.0.0" ]; then
  unzip -q -o "$DL/build-tools35.zip" -d "$TOOLS/.staging/bt35"
  mkdir -p "$ANDROID_HOME/build-tools"
  mv "$TOOLS/.staging/bt35"/android-15 "$ANDROID_HOME/build-tools/35.0.0"
  rm -rf "$TOOLS/.staging/bt35"
fi
if [ ! -d "$ANDROID_HOME/platforms/android-35" ]; then
  unzip -q -o "$DL/platform35.zip" -d "$TOOLS/.staging/p35"
  mkdir -p "$ANDROID_HOME/platforms"
  mv "$TOOLS/.staging/p35"/android-35 "$ANDROID_HOME/platforms/android-35"
  rm -rf "$TOOLS/.staging/p35"
fi
if [ ! -d "$ANDROID_HOME/cmake/3.22.1" ]; then
  unzip -q -o "$DL/cmake3221.zip" -d "$TOOLS/.staging/cm"
  mkdir -p "$ANDROID_HOME/cmake/3.22.1"
  cp -r "$TOOLS/.staging/cm"/* "$ANDROID_HOME/cmake/3.22.1/"
  rm -rf "$TOOLS/.staging/cm"
fi
if [ ! -d "$ANDROID_HOME/ndk/26.1.10909125" ]; then
  unzip -q -o "$DL/ndk-r26b.zip" -d "$TOOLS/.staging/ndk"
  mkdir -p "$ANDROID_HOME/ndk"
  mv "$TOOLS/.staging/ndk"/android-ndk-r26b "$ANDROID_HOME/ndk/26.1.10909125"
  rm -rf "$TOOLS/.staging/ndk"
fi
chmod -R +x "$ANDROID_HOME/build-tools/35.0.0" "$ANDROID_HOME/platform-tools" "$ANDROID_HOME/cmake/3.22.1/bin" 2>/dev/null || true

# SDK licenses（官方已知哈希，等同 sdkmanager --licenses 接受后生成的文件）
mkdir -p "$ANDROID_HOME/licenses"
printf '\n8933bad161af4178b1185d1a37fbf41ea5269c55\nd56f5187479451eabf01fb78af6dfcb131a6481e\n24333f8a63b6825ea9c5514f83c2829b004d1fee\n' > "$ANDROID_HOME/licenses/android-sdk-license"
printf '\n84831b9409646a918e30573bab4c9c91346d8abd\n' > "$ANDROID_HOME/licenses/android-sdk-preview-license"

# ---------- 3. Gradle 代理（从环境变量生成，不在脚本里写密钥） ----------
if [ -n "${https_proxy:-}" ]; then
  python3 - <<'PYEOF'
import os, urllib.parse
u = urllib.parse.urlparse(os.environ.get('https_proxy', ''))
lines = [
    f"systemProp.http.proxyHost={u.hostname}",
    f"systemProp.http.proxyPort={u.port}",
    f"systemProp.https.proxyHost={u.hostname}",
    f"systemProp.https.proxyPort={u.port}",
]
user = urllib.parse.unquote(u.username or '')
pw = urllib.parse.unquote(u.password or '')
if user:
    lines += [f"systemProp.http.proxyUser={user}", f"systemProp.https.proxyUser={user}"]
if pw:
    lines += [f"systemProp.http.proxyPassword={pw}", f"systemProp.https.proxyPassword={pw}"]
lines += ["systemProp.http.nonProxyHosts=localhost|127.0.0.1",
          "systemProp.https.nonProxyHosts=localhost|127.0.0.1"]
os.makedirs(os.path.expanduser("~/.gradle"), exist_ok=True)
p = os.path.expanduser("~/.gradle/gradle.properties")
with open(p, "w") as f:
    f.write("\n".join(lines) + "\n")
os.chmod(p, 0o600)
print("Gradle proxy config written to ~/.gradle/gradle.properties")
PYEOF
fi

# ---------- 4. 构建 ----------
cd "$MOBILE_DIR"
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund
fi
if [ ! -d android ]; then
  CI=1 npx expo prebuild --platform android --no-install
fi
echo "sdk.dir=$ANDROID_HOME" > android/local.properties

cd android
# 注意：Gradle 客户端在 stdin 关闭/EOF 时会直接取消构建（daemon 报 "terminated in response
# to a user interrupt"、客户端报 "Could not receive a message from the daemon"）。
# 无终端环境（systemd/nohup）下运行本脚本时要把 stdin 撑住，例如：
#   sleep infinity | bash ops/build-android-local.sh
# 用 curl 预下载的本地 Gradle 发行版，而不是 ./gradlew：
# wrapper 是 Java 程序，在本机走 egress 代理时 TLS 隧道会失败（services.gradle.org 下载不下来）。
GRADLE_BIN="$TOOLS/gradle-8.10.2/bin/gradle"
if [ ! -x "$GRADLE_BIN" ]; then
  sdk_zip gradle-8.10.2-bin.zip "https://services.gradle.org/distributions/gradle-8.10.2-bin.zip"
  mkdir -p "$TOOLS/.staging"
  unzip -q -o "$DL/gradle-8.10.2-bin.zip" -d "$TOOLS/.staging"
  mv "$TOOLS/.staging/gradle-8.10.2" "$TOOLS/gradle-8.10.2"
fi
# 只打 arm64-v8a（现代手机通用）：本机内存/CPU 紧张，四架构全打容易 OOM 且慢数倍。
# 需要全架构时去掉 -PreactNativeArchitectures 参数即可（gradle.properties 默认四架构）。
"$GRADLE_BIN" assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a -Dorg.gradle.jvmargs="-Xmx2048m -XX:MaxMetaspaceSize=512m"

# ---------- 5. 收集产物 + 必要时补签 ----------
OUT_DIR="$PROJECT_ROOT/builds"
mkdir -p "$OUT_DIR"
REL_DIR="app/build/outputs/apk/release"
APK=""
for cand in "$REL_DIR/app-release.apk" "$REL_DIR/app-release-unsigned.apk"; do
  [ -f "$cand" ] && APK="$cand" && break
done
[ -n "$APK" ] || { echo "ERROR: release APK not found under $REL_DIR"; exit 1; }

TARGET="$OUT_DIR/guanyi-test.apk"
if apksigner verify "$APK" >/dev/null 2>&1; then
  cp "$APK" "$TARGET"
  echo "==> APK 已签名（模板 debug key），直接复制"
else
  echo "==> APK 未签名，zipalign + debug key 补签"
  DEBUG_KS="$HOME/.android/debug.keystore"
  if [ ! -f "$DEBUG_KS" ]; then
    mkdir -p "$HOME/.android"
    keytool -genkeypair -v -keystore "$DEBUG_KS" -storepass android -alias androiddebugkey \
      -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
      -dname "CN=Android Debug,O=Android,C=US"
  fi
  zipalign -f -p 4 "$APK" "$OUT_DIR/guanyi-test-aligned.apk"
  apksigner sign --ks "$DEBUG_KS" --ks-pass pass:android --key-pass pass:android \
    --out "$TARGET" "$OUT_DIR/guanyi-test-aligned.apk"
  rm -f "$OUT_DIR/guanyi-test-aligned.apk"
fi

# ---------- 6. 验证 ----------
echo "==> 验证 $TARGET"
apksigner verify --print-certs "$TARGET" | head -5
aapt dump badging "$TARGET" | head -3
ls -lh "$TARGET"
echo "DONE: $TARGET"
