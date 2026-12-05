#!/bin/bash
# Recreate the systemd service after a VM replacement (run as root).
set -e
cp "$(dirname "$0")/yijing-app.service" /etc/systemd/system/yijing-app.service
systemctl daemon-reload
systemctl enable --now yijing-app.service
systemctl status yijing-app.service --no-pager
