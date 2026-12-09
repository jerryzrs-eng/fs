source /workspace/.fs-onboarding/playwright-env.sh
for trial in baseline-v2 candidate-v2 candidate-classic candidate-v2-noactors; do
 dir=/workspace/unified-v033
 mode=v2
 case "$trial" in
  baseline-v2) dir=/tmp/stab38/da-baseline ;;
  candidate-classic) mode=classic ;;
  candidate-v2-noactors) mode='v2&disablePresentation=actors' ;;
 esac
 (cd "$dir" && PRESENTATION_UNDER_TEST="$mode" CASE_VARIANT="$trial" ./node_modules/.bin/playwright test --config=/tmp/stab38/ci/equipment.config.mts --workers=1 --grep '生产仓库选址、订领、双槽穿戴、移交和离线存档闭环') >"/tmp/stab38/ci/equip-$trial.log" 2>&1
 echo "$trial $?" >> /tmp/stab38/ci/equip-status
done
