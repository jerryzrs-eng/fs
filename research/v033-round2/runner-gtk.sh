#!/usr/bin/env bash
# Disposable GitHub Ubuntu runner, before launching the local-only native view.
# AppArmor normally denies userns to the bubblewrap executable used by WebKitGTK.
# Grant only this executable the userns policy it needs. Keep WebKit's sandbox.
set -euo pipefail
if [[ -r /proc/sys/kernel/apparmor_restrict_unprivileged_userns ]] && [[ $(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns) == 1 ]]; then
  sudo apparmor_parser -r <<'PROFILE'
abi <abi/4.0>,
include <tunables/global>
profile da_webkit_bwrap /usr/bin/bwrap flags=(unconfined) {
  userns,
}
PROFILE
fi
