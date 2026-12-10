#!/usr/bin/env python3
"""Génère le SQL d'import initial depuis le classeur maître Google Sheets (export .xlsx).

Usage :
    python3 scripts/import_classeur.py MAITRE_previsions_enlevement.xlsx > supabase/seed.sql
    python3 scripts/import_classeur.py MAITRE.xlsx --sans-reservations > supabase/seed.sql

Onglets lus : Ref_Produits, Ref_Clients, Ref_Navires (navires « Actif »), Dispos, Conso.
Le SQL produit est idempotent sur les référentiels (on conflict) ; les dispos et
réservations sont ajoutées, donc à lancer une seule fois sur une base vide.
"""
import argparse
import datetime as dt
import re
import sys
import unicodedata

import openpyxl


def q(v):
    if v is None:
        return "null"
    if isinstance(v, (int, float)):
        return str(int(v))
    return "'" + str(v).replace("'", "''") + "'"


def slug(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def rows(ws, start=2):
    for r in ws.iter_rows(min_row=start, values_only=True):
        if r and r[0] not in (None, ""):
            yield r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("classeur")
    ap.add_argument("--sans-reservations", action="store_true", help="n'importe pas l'onglet Conso")
    a = ap.parse_args()
    wb = openpyxl.load_workbook(a.classeur, data_only=True)
    out = ["-- Import du classeur maître, généré le " + dt.datetime.now().strftime("%d/%m/%Y %H:%M"), "begin;"]
    warn = []

    # Produits
    seen_codes = set()
    n = 0
    for r in rows(wb["Ref_Produits"]):
        cip, lib, code, orig = int(r[0]), r[1], r[2], r[3]
        if code in seen_codes:
            warn.append(f"Code article en double ignoré pour le CIP {cip} : {code}")
            code = None
        if code:
            seen_codes.add(code)
        out.append(f"insert into produits (cip, libelle, code_article, origine) values ({cip}, {q(lib)}, {q(code)}, {q(orig)}) "
                   "on conflict (cip) do update set libelle = excluded.libelle, code_article = excluded.code_article, origine = excluded.origine;")
        n += 1
    warn.append(f"{n} produits")

    # Destinataires
    n = 0
    for r in rows(wb["Ref_Clients"]):
        out.append(f"insert into destinataires (nom, slug) values ({q(r[0])}, {q(slug(r[0]))}) on conflict (nom) do nothing;")
        n += 1
    warn.append(f"{n} destinataires")

    # Navires actifs
    actifs = [r[0] for r in rows(wb["Ref_Navires"]) if str(r[1]).strip().lower() == "actif"]
    for nom in actifs:
        out.append(f"insert into navires (nom) values ({q(nom)}) on conflict (nom) do nothing;")
    warn.append(f"{len(actifs)} navires actifs : " + ", ".join(actifs))

    # Dispos
    n = 0
    for r in rows(wb["Dispos"]):
        nav, desig, pal, jour, cren, cip = r[0], r[1], r[2], r[3], r[4], r[6]
        if nav not in actifs:
            continue
        if not isinstance(cip, (int, float)):
            warn.append(f"Dispo ignorée (CIP non référencé) : {desig}")
            continue
        if not pal or not jour:
            continue
        jour = jour.date() if isinstance(jour, dt.datetime) else jour
        cren = "PM" if str(cren).strip().upper() == "PM" else "AM"
        out.append("insert into dispos (navire_id, cip, jour, creneau, quantite, designation_collee, cree_par) "
                   f"select id, {int(cip)}, '{jour.isoformat()}', '{cren}', {int(pal)}, {q(desig)}, 'import classeur' from navires where nom = {q(nav)};")
        n += 1
    warn.append(f"{n} lignes de dispos")

    # Réservations en cours (onglet Conso)
    if not a.sans_reservations:
        ordres = {}
        for r in rows(wb["Conso"]):
            mur, jour, cren, nav, cip, pal, ref = r[0], r[1], r[2], r[3], r[4], r[5], r[6]
            if nav not in actifs or not cip or not pal:
                continue
            jour = jour.date() if isinstance(jour, dt.datetime) else jour
            if cren not in ("AM", "PM"):
                warn.append(f"Réservation sans créneau comptée en AM : {mur} {ref}")
                cren = "AM"
            key = (mur, str(ref or "").strip(), jour, cren)
            ordres.setdefault(key, []).append((nav, int(cip), int(pal)))
        for (mur, ref, jour, cren), ls in ordres.items():
            ref = ref or "(sans réf.)"
            out.append("with o as (insert into ordres (destinataire_id, reference, jour, creneau) "
                       f"select id, {q(ref)}, '{jour.isoformat()}', '{cren}' from destinataires where nom = {q(mur)} returning id) "
                       "insert into lignes (ordre_id, navire_id, cip, quantite) select o.id, n.id, v.cip, v.q from o, (values "
                       + ", ".join(f"({q(nav)}, {cip}, {pal})" for nav, cip, pal in ls)
                       + ") v(nav, cip, q) join navires n on n.nom = v.nav;")
        warn.append(f"{len(ordres)} ordres de chargement repris")

    out.append("select journaliser('import classeur', 'import_initial', null);")
    out.append("commit;")
    print("\n".join(out))
    for w in warn:
        print("-- " + w, file=sys.stderr)


if __name__ == "__main__":
    main()
