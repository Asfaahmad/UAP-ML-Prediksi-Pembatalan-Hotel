"""StayGuard versi online (Streamlit Community Cloud).

Tampilan web yang sama dengan versi Flask (app/), dibungkus sebagai komponen Streamlit.
Panggilan API dari halaman dijawab oleh stayguard.service.Layanan, kode yang juga dipakai Flask.
"""
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

from stayguard.service import Layanan

ROOT = Path(__file__).resolve().parent
st.set_page_config(page_title="StayGuard", page_icon="🏨", layout="wide", initial_sidebar_state="collapsed")
st.markdown("""<style>
header[data-testid="stHeader"], footer, #MainMenu, [data-testid="stToolbar"], [data-testid="stDecoration"] { display: none !important; }
.stApp, [data-testid="stAppViewContainer"], [data-testid="stMain"] { background: #10302D; }
.block-container, [data-testid="stMainBlockContainer"] { padding: 0 !important; max-width: 100% !important; }
[data-testid="stVerticalBlock"] { gap: 0 !important; }
iframe { display: block; border: 0; }
</style>""", unsafe_allow_html=True)


@st.cache_resource(show_spinner="Menyiapkan model StayGuard…")
def layanan() -> Layanan:
    return Layanan(ROOT / "models")


komponen = components.declare_component("stayguard", path=str(ROOT / "streamlit_component"))
ss = st.session_state
ss.setdefault("resp", {})
ss.setdefault("selesai", set())
lay = layanan()

nilai = komponen(resp=ss.resp, key="stayguard", default=None)
if isinstance(nilai, dict) and nilai.get("id") and nilai["id"] not in ss.selesai:
    ss.selesai.add(nilai["id"])
    status, data = lay.call(str(nilai.get("url", "")), nilai.get("body"))
    resp = dict(list(ss.resp.items())[-8:])
    resp[nilai["id"]] = [status, data]
    ss.resp = resp
    st.rerun()
