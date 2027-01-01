# Acceptance report

Run on 31 Dec 2026 to 1 Jan 2027 with `sudo engine/tests/run.sh`: **8 tests, all pass**.

The real dnsx, httpx, katana and Chromium ran against mock sites in an isolated network namespace. Foreign addresses
were routed to an interface that drops packets, so the shutdown detector had to recognise the shutdown by itself.

## Required checks

| Required | Result |
| --- | --- |
| Healthy page | Working |
| Very slow page (7 s, longer than the first time limit) | Working, slow |
| Page with broken assets | Working, incomplete |
| CAPTCHA page | Unknown |
| Filtering page with HTTP 200 | Filtered |
| "pytorch" four links deep | found at its exact address `https://deep.ir/tools/science/item-7.html` |
| Test data stays out of the real database | real data folder unchanged; the app refuses loopback and home-network addresses |

## Checked as well

| Case | Result |
| --- | --- |
| Page that stops half way and never finishes | Working, slow, incomplete |
| Only `www` exists, only http works, or one of two resolvers returns the filtering address | Working |
| Site built entirely by JavaScript | Working; its inner page is searchable |
| Article that mentions 10.10.34.36 in its text | Working, not Filtered |
| Challenge page, login page, 403, 502 | Unknown |
| All resolvers return 10.10.34.36 | Filtered |
| No DNS name, no answer, or connection closed | Unreachable, only after every retry; kept and re-checked |
| Dead site while our own network is down | no verdict recorded |
| Quick pass on a slow or dead site | never "Unreachable", only queued for the full check |
| `pytorch/` in a listing of 90,000 packages | folder address returned first, archive listed but not downloaded |
| Second package in the same listing | its own folder found |
| Pause and resume | no page read twice |
| Old windows-1256 page, ي/ك spelling | found with normal Persian spelling |
| Second search for a word already read | under 1 ms |
| robots.txt, endless calendar, Google and Telegram links | obeyed, stopped, never contacted |
| International internet returns during a search | search stops, database read-only, no further request |
| Foreign DNS in the settings | refused |

The interface was also clicked through in the same simulated shutdown: search, pause, resume, delete, check now, mark as
working, add source, settings. With the full database of 127,322 sites, a search started in under 0.1 s and a status
request took about 8 ms.

## Every outgoing connection

| To | By | When |
| --- | --- | --- |
| Six foreign addresses, port 443: 209.51.188.116, 131.188.12.211, 199.185.178.80, 150.65.7.130, 145.220.21.40, 204.15.11.70 | engine | about every 30 s while the app runs |
| Domestic DNS, port 53: 217.218.127.127, 217.218.155.155, 178.22.122.100, 185.51.200.2, 185.98.113.113, 45.9.252.80, 5.200.200.200, 78.157.42.100, plus the system's own if it is in Iran or on the local network | engine, dnsx, httpx, katana | shutdown only, except a reachability test when no foreign host answers |
| Sites in the database and links found on them, including `/robots.txt` | httpx, katana, Chromium, a TCP test | shutdown only |
| `search.bertina.ir` | httpx, Chromium if needed | once per deep search |
| `iran.chabokan.net`, `radio.9craft.ir` and directory pages you add | httpx, Chromium if needed | shutdown only, once a day |

**The first row is a deliberate exception to "nothing foreign".** It is the only way to know that international internet
is back. It is a bare TLS handshake to fixed addresses: no DNS lookup, no HTTP request, and no Google, CDN or DNS
service among them. The list is at the top of `engine/rozaneh/netstate.py`.

Evidence: all packets of the installed bundle were recorded in an isolated network. It contacted those six addresses
and the eight DNS servers, nothing else. The app counts its own connections under «گزارش».

## Limits

**Not tested**

- Nothing was tested inside Iran, during a real shutdown, or on the HP ZBook. The build machine could not reach Iranian
  sites. Tests ran on Debian 12; Ubuntu itself was not available.
- Bertina's real result list was not seen, only its page shell. Results are recognised as links to other sites. If its
  format differs, the search continues without it and says so.
- radio.9craft.ir turned out to be an online radio, not a list of sites, so it contributes one entry.

**By design**

- "Not found" covers only the pages read so far, and the app always says how many.
- A site behind a CAPTCHA, login or anti-bot page stays Unknown. Use «برای من باز می‌شود» if it opens for you.
- An unknown provider page shown instead of a site may count as Working until the same page appears for several sites.
- Files are listed by name and address, never downloaded. Text inside PDF files is not searched.
- If exactly one foreign host answers, the app assumes a shutdown with a whitelisted host. A running VPN counts as
  international internet.
- The return of international internet is noticed within about half a minute. Checks from that half minute are kept.
- Inner pages are read again after 14 days, and only during a new search. Home pages are refreshed daily.
- Tags come from a dictionary, not from understanding, so some will be off.

**Resources**

- A first pass over all sites is estimated at 12 to 21 hours, calculated from the configured time limits. Sites that
  stay silent take longer, because each one gets every retry. Mirrors, listed and added sites go first.
- The engine uses about 0.5 GB of memory. During heavy checking the tools and Chromium add up to about 2 GB.
- On Ubuntu 23.10 and later, Chromium's sandbox needs one AppArmor rule. The installer prints the command. Without it
  the browser check runs unsandboxed, and «گزارش» says so.
