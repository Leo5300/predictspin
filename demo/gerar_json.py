"""Gera normal.json, atencao.json e alarme.json da demonstração por atalhos (dados SIMULADOS).

Base: a mediana de 600 janelas do simulador (analise/simulador.py, gerar_payload) a 1120 rpm, etapa T3,
condição normal, modo normal, semente 11. ATENÇÃO e ALARME multiplicam as medidas em g e a velocidade dos
pontos indicados (a curtose fica igual, porque não entra no estado do ponto):

    ATENÇÃO  A x 1,30                 (B e C normais)
    ALARME   A x 1,60 e B x 1,25      (C normal)

Os fatores foram escolhidos contra a referência simulada que estava ativa na produção em 07/12/2026
(versão 1, 90 janelas por célula na marcha de 1120 rpm). Com o ruído de 1% que o demo.ps1 aplica, o z
calculado pela mesma regra da API (pior z entre RMS, velocidade, pico, 1X, 2X e 3X; fica a menor entre T1
e T3) dá: NORMAL A, B e C abaixo de 1; ATENÇÃO A de 3,2 a 3,9 (abaixo de 4, para descer do ALARME pela
histerese); ALARME A de 6,3 a 7,2 e B de 3,5 a 4,5. Outra referência dá outros z: veja demo/README.txt.

Uso (na raiz do repositório): python demo/gerar_json.py
"""
import json
import random
import statistics
import sys
from datetime import datetime, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
sys.path.insert(0, str(RAIZ.parent / "analise"))
import simulador  # noqa: E402

ROTACAO = 1120
JANELAS = 600
SEMENTE = 11
MARCADOR = "__MEDIDO_EM__"
FATORES = {
    "normal": {},
    "atencao": {"A": 1.30},
    "alarme": {"A": 1.60, "B": 1.25},
}
EM_G = ("rms_g", "pico_g", "o1x", "o2x", "o3x")
CASAS = {"rms_g": 5, "pico_g": 5, "o1x": 5, "o2x": 5, "o3x": 5, "vel_rms_mm_s": 4, "curtose": 4}


def mediana_do_simulador():
    rng = random.Random(SEMENTE)
    agora = datetime.now(timezone.utc)
    janelas = [simulador.gerar_payload("ps-sim-01", agora, ROTACAO, "T3", "normal", "normal", rng)
               for _ in range(JANELAS)]
    janelas = [j for j in janelas if not j["saturou"]]
    base = {
        "rotacao_rpm": round(statistics.median(j["rotacao_rpm"] for j in janelas), 1),
        "pontos": {p: {c: statistics.median(j["pontos"][p][c] for j in janelas) for c in CASAS}
                   for p in simulador.PONTOS},
        "canais": {c: round(statistics.median(j["canais"][c] for j in janelas), 2) for c in simulador.CANAIS},
    }
    return base


def payload(base, fatores):
    pontos = {}
    for p, med in base["pontos"].items():
        k = fatores.get(p, 1.0)
        pontos[p] = {c: round(v * k if c in EM_G or c == "vel_rms_mm_s" else v, CASAS[c]) for c, v in med.items()}
    esperadas = simulador.TAXA_AMOSTRAS_HZ * simulador.INTERVALO_JANELAS_S
    return {
        "dispositivo": "ps-sim-01",
        "medido_em": MARCADOR,
        "rotacao_rpm": base["rotacao_rpm"],
        "saturou": False,
        "modo": "normal",
        "amostras": esperadas,
        "amostras_esperadas": esperadas,
        "firmware_versao": simulador.FIRMWARE_SIMULADO,
        "calibracao": {p: simulador.CALIBRACAO_SIMULADA for p in simulador.PONTOS},
        "eixos": {p: simulador.EIXO_SIMULADO for p in simulador.PONTOS},
        "pontos": pontos,
        "canais": base["canais"],
    }


def main():
    base = mediana_do_simulador()
    for nome, fatores in FATORES.items():
        destino = RAIZ / f"{nome}.json"
        destino.write_text(json.dumps(payload(base, fatores), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("gravado", destino.name)


if __name__ == "__main__":
    main()
