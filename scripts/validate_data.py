"""
validate_data.py -- valida os artefatos gerados em public/data.

Este script nao baixa nada. Ele verifica se os JSONs commitados obedecem ao
contrato minimo que o frontend assume: mesma malha municipal, codigos IBGE de
7 digitos, contagem esperada e ranges plausiveis por indicador.
"""

import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
EXPECTED_MUNICIPALITIES = 5570

VALID_UFS = {
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS",
    "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC",
    "SP", "SE", "TO",
}

THEME_CONTRACTS = {
    "urbanizacao.json": {
        "fields": {
            "pct_urbana": (0, 100),
            "pct_rural": (0, 100),
        },
        "sum_fields": ("pct_urbana", "pct_rural"),
    },
    "faixa-etaria.json": {
        "fields": {
            "pct_0_14": (0, 100),
            "pct_15_29": (0, 100),
            "pct_30_49": (0, 100),
            "pct_50_64": (0, 100),
            "pct_65_mais": (0, 100),
        },
        "sum_fields": (
            "pct_0_14",
            "pct_15_29",
            "pct_30_49",
            "pct_50_64",
            "pct_65_mais",
        ),
    },
    "educacao.json": {
        "fields": {
            "taxa_alfabetizacao": (0, 100),
        },
    },
    "renda.json": {
        "fields": {
            "renda_media": (0, 50000),
        },
    },
}


def load_json(name):
    path = DATA / name
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def is_muni_code(code):
    return isinstance(code, str) and len(code) == 7 and code.isdigit()


def collect_topo_codes(topo):
    obj_key = next(iter(topo.get("objects", {})), None)
    if not obj_key:
        raise ValueError("TopoJSON sem objects")

    codes = []

    def visit(geometry):
        if not geometry:
            return
        if geometry.get("type") == "GeometryCollection":
            for child in geometry.get("geometries", []):
                visit(child)
            return
        props = geometry.get("properties") or {}
        code = str(props.get("codarea", "")).strip()
        codes.append(code)

    visit(topo["objects"][obj_key])
    return codes


def validate_codes(label, keys, expected_codes, errors):
    keys = list(keys)
    bad = [k for k in keys if not is_muni_code(k)]
    duplicates = sorted({k for k in keys if keys.count(k) > 1})
    extra = sorted(set(keys) - expected_codes)
    missing = sorted(expected_codes - set(keys))

    if bad:
        errors.append(f"{label}: codigos invalidos: {bad[:5]}")
    if duplicates:
        errors.append(f"{label}: codigos duplicados: {duplicates[:5]}")
    if extra:
        errors.append(f"{label}: codigos fora da malha: {extra[:5]}")
    if missing:
        errors.append(f"{label}: codigos ausentes: {missing[:5]}")


def validate_municipios(mesh_codes, errors):
    municipios = load_json("municipios.json")
    validate_codes("municipios.json", municipios.keys(), mesh_codes, errors)

    for code in sorted(mesh_codes):
        item = municipios.get(code)
        if not isinstance(item, dict):
            errors.append(f"municipios.json:{code}: registro ausente ou invalido")
            continue
        if not item.get("n"):
            errors.append(f"municipios.json:{code}: nome vazio")
        if item.get("uf") not in VALID_UFS:
            errors.append(f"municipios.json:{code}: UF invalida ({item.get('uf')!r})")
        if not isinstance(item.get("p"), int) or item["p"] < 0:
            errors.append(f"municipios.json:{code}: populacao invalida ({item.get('p')!r})")
        area = item.get("a")
        if not isinstance(area, (int, float)) or area <= 0:
            errors.append(f"municipios.json:{code}: area invalida ({area!r})")


def validate_theme(file_name, contract, mesh_codes, errors):
    payload = load_json(file_name)
    validate_codes(file_name, payload.keys(), mesh_codes, errors)

    fields = contract["fields"]
    for code in sorted(mesh_codes):
        item = payload.get(code)
        if not isinstance(item, dict):
            errors.append(f"{file_name}:{code}: registro ausente ou invalido")
            continue
        for field, (lo, hi) in fields.items():
            value = item.get(field)
            if not isinstance(value, (int, float)):
                errors.append(f"{file_name}:{code}: {field} nao numerico ({value!r})")
                continue
            if value < lo or value > hi:
                errors.append(f"{file_name}:{code}: {field} fora do range [{lo}, {hi}] ({value})")

        sum_fields = contract.get("sum_fields")
        if sum_fields:
            total = sum(item.get(field, 0) for field in sum_fields)
            if abs(total - 100) > 0.08:
                errors.append(f"{file_name}:{code}: percentuais somam {total:.2f}, nao 100")


def main():
    errors = []

    mesh_codes_list = collect_topo_codes(load_json("mesh.json"))
    validate_codes("mesh.json", mesh_codes_list, set(mesh_codes_list), errors)
    mesh_codes = set(mesh_codes_list)
    if len(mesh_codes) != EXPECTED_MUNICIPALITIES:
        errors.append(
            f"mesh.json: esperado {EXPECTED_MUNICIPALITIES} municipios, obtido {len(mesh_codes)}"
        )

    state_codes = collect_topo_codes(load_json("states.json"))
    if len(set(state_codes)) != 27:
        errors.append(f"states.json: esperado 27 UFs, obtido {len(set(state_codes))}")

    validate_municipios(mesh_codes, errors)
    for file_name, contract in THEME_CONTRACTS.items():
        validate_theme(file_name, contract, mesh_codes, errors)

    if errors:
        print("Validacao dos dados falhou:")
        for error in errors[:80]:
            print(f"  - {error}")
        if len(errors) > 80:
            print(f"  ... mais {len(errors) - 80} erros")
        return 1

    print(
        f"Dados validos: {EXPECTED_MUNICIPALITIES} municipios, "
        f"{len(THEME_CONTRACTS)} temas e 27 UFs."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
