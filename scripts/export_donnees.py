#!/usr/bin/env python3
"""Exporte le classeur maître en JSON pour l'import initial par l'app (/api/setup/import).

Usage : python3 scripts/export_donnees.py MAITRE_previsions_enlevement.xlsx > data/donnees_initiales.json
"""
import datetime as dt
import json
import re
import sys
import unicodedata

import openpyxl


def slug(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def rows(ws):
    for r in ws.iter_rows(min_row=2, values_only=True):
        if r and r[0] not in (None, ""):
            yield r


def iso(d):
    return (d.date() if isinstance(d, dt.datetime) else d).isoformat()


wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
codes, produits = set(), []
for r in rows(wb["Ref_Produits"]):
    code = r[2] if r[2] not in codes else None
    if code:
        codes.add(code)
    produits.append([int(r[0]), str(r[1]), code, r[3]])
destinataires = [[r[0], slug(r[0])] for r in rows(wb["Ref_Clients"])]
navires = [r[0] for r in rows(wb["Ref_Navires"]) if str(r[1]).strip().lower() == "actif"]
dispos = []
for r in rows(wb["Dispos"]):
    if r[0] in navires and isinstance(r[6], (int, float)) and r[2] and r[3]:
        dispos.append([r[0], int(r[6]), iso(r[3]), "PM" if str(r[4]).strip().upper() == "PM" else "AM", int(r[2]), r[1]])
ordres = {}
for r in rows(wb["Conso"]):
    if r[3] in navires and r[4] and r[5]:
        key = (r[0], str(r[6] or "(sans réf.)").strip(), iso(r[1]), r[2] if r[2] in ("AM", "PM") else "AM")
        ordres.setdefault(key, []).append([r[3], int(r[4]), int(r[5])])
json.dump({"produits": produits, "destinataires": destinataires, "navires": navires, "dispos": dispos,
           "ordres": [[*k, v] for k, v in ordres.items()]}, sys.stdout, ensure_ascii=False, separators=(",", ":"))
