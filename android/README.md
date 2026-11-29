# 构建与测试

生产代码在 `src/`，本地网页在 `assets/`。正式包与离线测试包使用不同的包名、签名和数据目录。

## 构建正式 APK

环境为 Windows、Python 3.9 或更高、JDK 17、Android Platform 35 和 Build Tools 35.0.0。设置 `JAVA_HOME`、`ANDROID_HOME` 及 `CAMPUS_RECORDS_SIGNING_DIR`。最后一项指向仓库以外用于私下保存签名文件的目录。若已有项目工具包，也可设置 `DREAM_ANDROID_TOOLS`，其中应有 `jdk/<JDK>/bin`、`sdk/platform/<平台>/android.jar` 和 `sdk/build-tools/<版本>/aapt2.exe`。

从仓库根目录运行：

```powershell
python android/build.py
```

输出位于 `build/campus-records-1.1.5.apk`。首次构建会在指定签名目录生成密钥与密码文件。发布者请将两者一起离线备份，后续更新使用同一套签名。其他人自行生成的签名只能用于自己的构建。

## 离线测试

```powershell
node android/tests/ui.test.cjs
python android/tests/build_vault_test.py
```

第二条命令生成 `build/offline-tests.apk`。该包没有联网权限，安装到模拟器后启动测试入口，日志标签为 `DreamVaultTest`。测试覆盖加密存储、筛选分页、报名状态判断、个人标记和后台任务。正式 APK 只编译 `src/` 中的 Java 文件。
