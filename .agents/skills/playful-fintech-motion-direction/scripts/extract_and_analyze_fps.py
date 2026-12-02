#!/usr/bin/env python3
"""
Extrai quadros respeitando exatamente o FPS original (CFR/VFR via -fps_mode passthrough),
analisa a taxa de quadros via ffprobe, gera folhas de contato 6x6 rotuladas e calcula
curvas de energia de movimento (MAD) quadro a quadro.

Uso:
  python extract_and_analyze_fps.py <video.mp4> --out <pasta_saida> [--sheets] [--quadrants]
"""

import argparse
import collections
import json
import os
import shutil
import statistics
import subprocess
import sys
from pathlib import Path


def find_binary(name: str) -> str:
    found = shutil.which(name)
    if found:
        return found
    # Fallback para instalação padrão WinGet no Windows
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        winget_root = Path(local_app) / "Microsoft" / "WinGet" / "Packages"
        if winget_root.exists():
            matches = list(winget_root.rglob(f"{name}.exe"))
            if matches:
                return str(matches[0])
    raise FileNotFoundError(
        f"Binário '{name}' não encontrado no PATH. Instale com: winget install Gyan.FFmpeg.Essentials"
    )


def probe_video(ffprobe: str, video_path: str) -> dict:
    stream_cmd = [
        ffprobe, "-v", "quiet", "-print_format", "json",
        "-show_format", "-show_streams", video_path,
    ]
    meta = json.loads(subprocess.check_output(stream_cmd, text=True, encoding="utf-8"))

    frame_cmd = [
        ffprobe, "-v", "quiet", "-select_streams", "v:0",
        "-show_entries", "frame=pts_time,duration_time,pict_type,key_frame",
        "-print_format", "json", video_path,
    ]
    frames = json.loads(subprocess.check_output(frame_cmd, text=True, encoding="utf-8"))["frames"]
    vstream = next(s for s in meta["streams"] if s["codec_type"] == "video")

    pts = [float(f["pts_time"]) for f in frames if "pts_time" in f]
    deltas = [round(pts[i + 1] - pts[i], 6) for i in range(len(pts) - 1)]
    delta_hist = collections.Counter(deltas)
    mean_delta = statistics.mean(deltas) if deltas else 0.0
    stdev_delta = statistics.stdev(deltas) if len(deltas) > 1 else 0.0
    is_cfr = len(delta_hist) <= 2 and (max(deltas) - min(deltas) < 0.001 if deltas else True)

    return {
        "width": int(vstream["width"]),
        "height": int(vstream["height"]),
        "codec": vstream.get("codec_name"),
        "pix_fmt": vstream.get("pix_fmt"),
        "r_frame_rate": vstream.get("r_frame_rate"),
        "avg_frame_rate": vstream.get("avg_frame_rate"),
        "measured_fps": round(1.0 / mean_delta, 4) if mean_delta > 0 else 0.0,
        "duration_sec": float(vstream.get("duration", meta["format"].get("duration", 0))),
        "total_frames": len(frames),
        "cfr_exact": is_cfr,
        "delta_stdev_sec": round(stdev_delta, 8),
        "delta_histogram": delta_hist.most_common(6),
        "pict_types": dict(collections.Counter(f.get("pict_type") for f in frames)),
        "i_keyframes": [i for i, f in enumerate(frames) if f.get("key_frame") == 1],
    }


def extract_frames_original_fps(ffmpeg: str, video_path: str, out_dir: Path, fmt: str, quality: int) -> int:
    frames_dir = out_dir / "frames_original_fps"
    frames_dir.mkdir(parents=True, exist_ok=True)
    ext = "png" if fmt == "png" else "jpg"
    cmd = [ffmpeg, "-y", "-v", "warning", "-i", video_path, "-fps_mode", "passthrough"]
    if ext == "jpg":
        cmd += ["-q:v", str(quality)]
    cmd.append(str(frames_dir / f"frame_%04d.{ext}"))
    subprocess.check_call(cmd)
    return len(list(frames_dir.glob(f"frame_*.{ext}")))


def generate_contact_sheets(ffmpeg: str, video_path: str, out_dir: Path) -> int:
    sheets_dir = out_dir / "contact_sheets"
    sheets_dir.mkdir(parents=True, exist_ok=True)
    font_opt = ""
    if os.name == "nt" and Path(r"C:\Windows\Fonts\consolab.ttf").exists():
        font_opt = "fontfile='C\\:/Windows/Fonts/consolab.ttf':"
    vf = (
        f"scale=480:270,"
        f"drawtext={font_opt}text='F%{{eif\\:n+1\\:d\\:3}} %{{pts\\:flt}}s':"
        f"x=8:y=8:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.75,"
        f"tile=6x6"
    )
    cmd = [
        ffmpeg, "-y", "-v", "warning", "-i", video_path,
        "-fps_mode", "passthrough", "-vf", vf, "-q:v", "3",
        str(sheets_dir / "sheet_%02d.jpg"),
    ]
    subprocess.check_call(cmd)
    return len(list(sheets_dir.glob("sheet_*.jpg")))


def analyze_motion_energy(ffmpeg: str, video_path: str, quadrants: bool) -> dict:
    try:
        import numpy as np
    except ImportError:
        return {"skipped": "numpy não instalado; instale numpy para análise de energia de movimento."}

    w, h = (640, 360) if quadrants else (320, 180)
    cmd = [
        ffmpeg, "-v", "error", "-i", video_path,
        "-fps_mode", "passthrough", "-vf", f"scale={w}:{h}",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]
    raw = subprocess.check_output(cmd)
    n = len(raw) // (w * h * 3)
    frames = np.frombuffer(raw, dtype=np.uint8).reshape((n, h, w, 3)).astype(np.float32)

    mad = np.abs(frames[1:] - frames[:-1]).mean(axis=(1, 2, 3))
    top_cuts = [
        {"frame": int(i + 2), "mad": round(float(mad[i]), 2)}
        for i in range(len(mad))
        if mad[i] >= 13.0
    ]
    report = {
        "decoded_frames": n,
        "near_static_lt_0_5": int(np.sum(mad < 0.5)),
        "near_static_lt_1_0": int(np.sum(mad < 1.0)),
        "effective_on_1s_pct": round(float(np.mean(mad >= 1.0) * 100.0), 2),
        "major_impulses_mad_ge_13": top_cuts,
    }

    if quadrants:
        qw, qh = w // 2, h // 2
        qmap = {
            "TL": frames[:, :qh, :qw, :],
            "TR": frames[:, :qh, qw:, :],
            "BL": frames[:, qh:, :qw, :],
            "BR": frames[:, qh:, qw:, :],
        }
        q_report = {}
        for qname, qarr in qmap.items():
            qmad = np.abs(qarr[1:] - qarr[:-1]).mean(axis=(1, 2, 3))
            best_lag, best_d = 0, 999.0
            for lag in range(30, min(240, n - 30)):
                overlap = min(100, n - lag)
                d = float(np.abs(qarr[:overlap] - qarr[lag : lag + overlap]).mean())
                if d < best_d:
                    best_d, best_lag = d, lag
            q_report[qname] = {
                "static_lt_0_3": int(np.sum(qmad < 0.3)),
                "best_loop_lag_frames": best_lag,
                "best_loop_mad": round(best_d, 3),
            }
        report["quadrants"] = q_report
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Analisa FPS e extrai quadros no FPS original com FFmpeg.")
    parser.add_argument("video", help="Caminho do vídeo de entrada (.mp4, .mov, etc.)")
    parser.add_argument("--out", default="./video_analysis_out", help="Diretório de saída")
    parser.add_argument("--format", choices=["jpg", "png"], default="jpg", help="Formato dos quadros extraídos")
    parser.add_argument("--quality", type=int, default=2, help="Qualidade JPG FFmpeg (-q:v, 1=máx, 2=padrão)")
    parser.add_argument("--sheets", action="store_true", help="Gera folhas de contato 6x6 rotuladas")
    parser.add_argument("--quadrants", action="store_true", help="Analisa loops independentes em split-screen 2x2")
    args = parser.parse_args()

    ffmpeg = find_binary("ffmpeg")
    ffprobe = find_binary("ffprobe")
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    probe = probe_video(ffprobe, args.video)
    extracted = extract_frames_original_fps(ffmpeg, args.video, out_dir, args.format, args.quality)
    sheets = generate_contact_sheets(ffmpeg, args.video, out_dir) if args.sheets else 0
    motion = analyze_motion_energy(ffmpeg, args.video, args.quadrants)

    summary = {
        "video": str(Path(args.video).resolve()),
        "probe": probe,
        "extracted_frames": extracted,
        "contact_sheets": sheets,
        "motion": motion,
    }
    report_path = out_dir / "fps_motion_report.json"
    report_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    print(f"\nRelatório salvo em: {report_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
