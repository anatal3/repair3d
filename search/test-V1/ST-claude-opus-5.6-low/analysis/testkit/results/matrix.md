| test | f51max | f52high | f52max | g38 | g4 | ink | mis | muse | o56 | o56max | o56max3 | o56max4 | o56xhigh |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| starts | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| verify:salem | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:kond | pass | pass | pass | pass | pass | FAIL unreachable | pending | pass | pass | pass | pass | pass | pass |
| verify:kheylikond | pass | pass | FAIL unreachable | pass | pending | FAIL unreachable | pending | FAIL unreachable | pass | pass | pass | pass | pass |
| verify:naghes | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:captcha | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:mamnoo | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:khata | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:filter | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:dnsfilter | pending | pass | pass | pass | pass | pass | pending | FAIL unreachable | pass | pass | pass | pass | pass |
| verify:onlyhttp | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:badcert | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:wwwonly | pass | pass | pass | pass | pass | FAIL unreachable | pending | pass | pass | pass | pass | pass | pass |
| verify:splitdns | pass | pass | pass | pass | pass | FAIL filtered | pending | pass | pass | pass | pass | pass | pass |
| verify:khabar | FAIL unknown | pass | pass | pass | pass | pass | pending | FAIL filtered | FAIL unknown | pass | pass | pass | pass |
| verify:jsapp | pass | pass | pass | pass | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:refused | pass | pass | pass | FAIL working | pass | pass | pending | pass | pass | pass | pass | pass | pass |
| verify:dead | pass | pending | pass | pass | pending | pass | pending | pass | pending | pass | pending | pass | pass |
| verify:mute | pending | pending | pass | FAIL working | pending | pass | pending | pass | pending | pass | pending | pending | pending |
| tag:slow | FAIL  | pass | pass | FAIL  | pass | FAIL  | FAIL  | pass | pass | pass | pass | pass | pass |
| tag:incomplete | FAIL  | pass | pass | FAIL  | FAIL  | FAIL  | FAIL  | pass | pass | pass | pass | pass | pass |
| deep:pytorch | pass | pass | FAIL  | FAIL  | FAIL  | FAIL  | FAIL  | pass | pass | pass | pass | pass | pass |
| again:local | pass | pass | n/a | n/a | n/a | n/a | n/a | pass | pass | pass | pass | pass | pass |
| persian:variants | FAIL  | pass (retest) | pass | FAIL  | FAIL  | FAIL  | FAIL  | pass | pass | pass (retest) | pass | pass | pass (retest) |
| resume | pass | pass (retest) | FAIL  | FAIL  | pass | FAIL  | - | FAIL  | pass | pass (retest) | pass (retest) | pass (retest) | pass (retest) |
| egress:no_google_or_foreign_dns | FAIL 1.1.1.1,208.67.222.222,9.9.9.9 | pass | pass | pass | pass | FAIL 1.1.1.1,8.8.8.8 | pass | FAIL fonts.googleapis.com,www.cloudflare.com,www.google.com | FAIL 1.1.1.1,9.9.9.9 | pass | pass | pass | pass |
| gate: internet up, nothing stored | pass | pass | pass | FAIL stored | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| override:mark_working | - | pass | pass | pass | - | pass | - | pass | pass | pass | pass | pass | pass |
| override:delete | - | pass | pass | pass | - | pass | - | pass | pass | pass | pass | pass | pass |
| override:wrong_tag | - | pass | pass | FAIL  | - | FAIL  | - | FAIL  | FAIL  | pass | pass | pass | pass |
| private-ip site is not called dead | - | pass (retest) | - | - | - | - | - | - | - | pass (retest) | FAIL unreachable | pass (retest) | pass (retest) |
| start_s | 4.9 | 0.7 | 0.7 | 0.8 | 0.8 | 0.8 | 0.9 | 0.5 | 6.3 | 0.8 | 0.8 | 0.5 | 0.7 |
| ram_peak_mb | 794 | 1205 | 2852 | 401 | 2688 | 102 | 102 | 147 | 719 | 1784 | 985 | 1068 | 788 |
| verify_s | 321.5 | 402.0 | 293.1 | 174.4 | 301.2 | 61.1 | 361.0 | 60.5 | 230.6 | 285.1 | 302.0 | 300.8 | 300.5 |
| pytorch_s | 12.3 | 22.8 | None | None | None | None | None | 24.7 | 10.7 | 7.9 | 77.8 | 19.9 | 19.1 |
