#!/bin/bash
# 为 qtplant 的 CDN 域名绑定 HTTPS 证书。
#
# 背景：三个域名各自一张证书——泛域名 *.quanttide.com 只覆盖一级子域，
# 覆盖不到 lite.plant / studio.plant 这种二级子域，所以它们是单独签的。
#
#   域名                           证书目录（acme.sh）
#   plant.quanttide.com            ~/.acme.sh/*.quanttide.com_ecc（一级子域，泛域名证书覆盖）
#   lite.plant.quanttide.com       ~/.acme.sh/lite.plant.quanttide.com_ecc
#   studio.plant.quanttide.com     ~/.acme.sh/studio.plant.quanttide.com_ecc
#
# 续期（acme.sh 自动 90 天）后重跑本脚本更新 CDN 侧证书；terraform 不管证书内容（私钥不入库）。
#
# 用法：bash scripts/configure-cdn-cert.sh [域名]
#   不带参数则三个都刷一遍。
#
# 前置：本机已登录 aliyun CLI（AK 模式）；证书目录存在；python venv 有 aliyun-python-sdk-cdn
#   （证书内容走命令行参数会触发 E2BIG，所以走 SDK）。
set -e

VENV_PY="${QTPLANT_CDN_SDK_PY:-/tmp/cdnsdk/bin/python}"
if [ ! -x "$VENV_PY" ]; then
  echo "缺 aliyun-python-sdk-cdn 的运行环境：先建 venv 并 pip install aliyun-python-sdk-cdn aliyun-python-sdk-core，或用 QTPLANT_CDN_SDK_PY 指定" >&2
  exit 1
fi

DOMAINS=("$@")
if [ ${#DOMAINS[@]} -eq 0 ]; then
  DOMAINS=(plant.quanttide.com lite.plant.quanttide.com studio.plant.quanttide.com)
fi

"$VENV_PY" - "${DOMAINS[@]}" <<'PY'
import json, sys, time
from aliyunsdkcore.client import AcsClient
from aliyunsdkcdn.request.v20180510.SetDomainServerCertificateRequest import SetDomainServerCertificateRequest

CERT = {
    'plant.quanttide.com': ('/home/iguo/.acme.sh/*.quanttide.com_ecc/', '*.quanttide.com.key'),
    'lite.plant.quanttide.com': ('/home/iguo/.acme.sh/lite.plant.quanttide.com_ecc/', 'lite.plant.quanttide.com.key'),
    'studio.plant.quanttide.com': ('/home/iguo/.acme.sh/studio.plant.quanttide.com_ecc/', 'studio.plant.quanttide.com.key'),
}

cfg = json.load(open('/home/iguo/.aliyun/config.json'))['profiles'][0]
cli = AcsClient(cfg['access_key_id'], cfg['access_key_secret'], 'cn-hangzhou')

for domain in sys.argv[1:]:
    if domain not in CERT:
        print(f'跳过 {domain}：脚本里没有它的证书目录映射')
        continue
    cert_dir, key_name = CERT[domain]
    req = SetDomainServerCertificateRequest()
    req.set_DomainName(domain)
    req.set_ServerCertificateStatus('on')
    req.set_CertType('upload')
    req.set_CertName(f'cert-{domain.replace(".", "-")}-{int(time.time())}')
    req.set_ServerCertificate(open(cert_dir + 'fullchain.cer').read())
    req.set_PrivateKey(open(cert_dir + key_name).read())
    cli.do_action_with_exception(req)
    print(f'证书已绑定：{domain}')
PY

echo "验证："
for d in "${DOMAINS[@]}"; do
  printf '  %s -> %s\n' "$d" "$(curl -sS -o /dev/null -w '%{http_code}' -m 15 "https://$d/" 2>&1)"
done
