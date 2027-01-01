# Limits

## Not tested, because it was not possible

- **No real shutdown and no Iranian network.** The program was built where Iranian
  sites could not be reached from the test machine. It was tested on mock sites, and
  the installed bundle was run in an isolated network with a fake Iranian side
  (`scripts/rehearsal.sh`). Real networks are slower and stranger. Expect to adjust
  the time limits after the first real use.
- **Bertina's real results.** Only the outer shell of its page was visible while
  building; the result rows load later. The reader takes any outgoing link, redirect
  link or address in the page's data, and tries a browser if it finds none. It was
  tested against an imitation. If Bertina's line in the search panel says
  «نتیجه‌ای نداد» for words that clearly have results, this is the part to fix.
- **Ubuntu on the HP ZBook 15 G3.** Tested on Debian 12, x86-64. Build the bundle on
  the laptop itself and run `peyda test`.

## By design

- **Bertina asks robots to stay out of its search page** (`Disallow: /search?`). You
  named that address as a source, so one page per new term is read, as if you had
  opened it. It can be switched off in the settings.
- **A VPN looks like international internet.** While one is on, the program stays off.
- **One foreign host answering is not enough** to call the internet connected; two of
  the five must. During a shutdown a single site may be on an official allow list.
- **While the internet is up, nothing at all can be changed,** including deleting a
  site, correcting a tag or adding an address. Before a shutdown, put your addresses
  in `my-sources.txt`.
- **A page behind a challenge stays "unknown".** Nothing is solved or bypassed.
- **Files are listed, never downloaded.** Text inside PDF and Office files is not
  searched.
- **"Not found" only covers pages that were read,** and the program always says how many.

## Practical

- **127,324 names is a lot.** The curated lists are checked first. A full first pass
  takes many hours, and silent sites wait for a slow, patient check, best known first.
- **Disk use grows.** Every page's text and links are kept, with no automatic clean-up.
- **Words are matched from their beginning.** `torch` does not find `libtorch`, but
  `pyto` finds `pytorch`.
- **Symbols are ignored in a search.** `C++` and `C#` are both searched as `C`.
- **Tags come from a word list, not from understanding.** Some will be wrong; that is
  what «برچسب اشتباه» is for.
- **The filtering page may change.** Known addresses and patterns are recognised. A new
  one could be taken for a working site until the rules are updated.
- **Chromium's own sandbox is used where the system allows it.** Ubuntu 24.04 and later
  block it for programs outside the package manager; there the browser runs without
  it. `peyda browser-check` says which applies.
- **IPv4 only.**
- **The public lists age.** Rebuild the bundle from time to time while you can.
