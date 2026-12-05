# iOS 侧载（不用开发者账号、不上架）说明

路线：云端 Mac 打出**未签名 IPA** → Camila 在自己电脑上用**个人 Apple ID（免费）**签名 → 装到自己 iPhone。

## 1. 打未签名 IPA（GitHub Actions）

1. 把本项目推到一个 GitHub 私有仓库。
2. 在仓库 Actions 页面手动运行 workflow「Build unsigned IPA」（文件：`.github/workflows/build-unsigned-ipa.yml`，跑在 macOS runner 上，不需要任何 Apple 账号）。
3. 构建完成后下载 artifact `guanyi-unsigned-ipa`，里面是 `guanyi-unsigned.ipa`。

> 本机（Linux VM）无法运行 Xcode，所以这一步必须借 macOS 环境：GitHub Actions 或 EAS 的模拟器构建都行；但只有真机 .app 打成的未签名 IPA 才能继续侧载，模拟器构建装不到 iPhone 上。

## 2. 用个人 Apple ID 签名并安装（Sideloadly，Windows/Mac 均可）

1. 电脑上安装 Sideloadly（或 AltStore），iPhone 用数据线连电脑并点「信任」。
2. 在 Sideloadly 里选择 `guanyi-unsigned.ipa`，填入自己的 Apple ID（普通免费账号即可，不要开双重验证的应用专用密码之外的东西，按工具提示走）。
3. 点击开始，工具会用免费证书签名并安装到 iPhone。
4. iPhone 上到「设置 → 通用 → VPN 与设备管理」里信任自己的 Apple ID 证书。

## 限制（Apple 免费签名的规则，绕不过去）

- 签名 **7 天到期**，到期后 App 打不开，用 Sideloadly 重新签一次即可（数据一般保留）。
- 一个免费 Apple ID 同时最多装 3 个这样侧载的 App，每周新签 App 数量有限额。
- 这不是上架、不经过 App Store，只装在自己手机上。

## 注意

- `apps/mobile/app.json` 里的 `extra.apiBase` 目前还是占位地址 `https://api.example.com`。排盘等本地功能不受影响；账号、AI 解读等需要后端的功能，要等后端部署到公网后，把这个地址改成真实地址再重新打包。
- 包名目前是占位 `com.example.guanyi`，侧载自用没问题。
