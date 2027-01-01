#!/usr/bin/env bash
# Downloads the public lists and datasets the two builders in tools/ read.
#   bundle/fetch-inputs.sh FOLDER
set -euo pipefail
mkdir -p "$1/repos"; cd "$1"
raw=https://github.com
clone() { [ -d "repos/$2" ] || git clone -q --depth 1 "$raw/$1.git" "repos/$2"; }
clone roshan-research/hazm roshan-research_hazm
clone MiravaOrg/Mirava MiravaOrg_Mirava
clone Ali-F-Harandi/awesome-iran Ali-F-Harandi_awesome-iran
clone GhostFlagged/IrWatch GhostFlagged_IrWatch    # only read with --with-irwatch
get() { [ -s "$2" ] || curl -fL --retry 5 -o "$2" "$1"; }
latest=$raw/bootmortis/iran-hosted-domains/releases/latest/download
get $latest/domains.txt domains.txt
get $latest/surge_domainset_ads.txt ads.raw; sed 's/^\.//; /^#/d' ads.raw > ads.txt
rules=$raw/Chocolate4U/Iran-v2ray-rules/releases/latest/download
get $rules/geoip-lite.dat geoip-lite.dat
get $rules/geosite.dat geosite.dat
hf=https://huggingface.co/datasets
get $raw/HaniehP/PersianNER/raw/master/ArmanPersoNERCorpus.zip arman.zip   # CC BY 4.0
get $hf/HooshvareLab/pn_summary/resolve/main/data/pn_summary.zip pn_summary.zip
get $hf/dadashzadeh/Manufacturers-Persian/resolve/main/train.csv manuf.csv
get $hf/dadashzadeh/Collection-of-drug-names-in-Persian/resolve/main/train.csv drugs.csv
get $hf/dadashzadeh/Persian_Cooking/resolve/main/train.csv cooking.csv
get https://dumps.wikimedia.org/fawiki/latest/fawiki-latest-all-titles-in-ns0.gz fawiki.gz
get https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip wordnet.zip
get https://raw.githubusercontent.com/hugovk/top-pypi-packages/main/top-pypi-packages.min.json pypi.json
get https://popcon.debian.org/main/by_inst.gz popcon.gz
echo "inputs ready in $PWD"
