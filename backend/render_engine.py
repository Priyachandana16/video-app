import sys
import os

# Ensure UTF-8 output streams for Telugu, Hindi & Unicode characters
if hasattr(sys.stdout, 'reconfigure'):
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass
if hasattr(sys.stderr, 'reconfigure'):
    try:
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

import json
import re
import math
import subprocess
import shutil
from PIL import Image, ImageDraw, ImageFont

def get_ffmpeg_path():
    candidate = os.path.join(os.path.dirname(__file__), 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe')
    if os.path.exists(candidate):
        return candidate
    return 'ffmpeg'

def fit_image_to_rect(img, target_w, target_h, fit_mode='cover'):
    """Aspect-fill or fit image to target bounding box dimensions."""
    if fit_mode == 'contain':
        scale = min(target_w / float(img.width), target_h / float(img.height))
        new_w, new_h = max(1, int(img.width * scale)), max(1, int(img.height * scale))
        resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        bg = Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0))
        offset_x = (target_w - new_w) // 2
        offset_y = (target_h - new_h) // 2
        bg.paste(resized, (offset_x, offset_y))
        return bg
    else: # cover (default)
        scale = max(target_w / float(img.width), target_h / float(img.height))
        new_w, new_h = max(1, int(img.width * scale)), max(1, int(img.height * scale))
        resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        left = max(0, (new_w - target_w) // 2)
        top = max(0, (new_h - target_h) // 2)
        return resized.crop((left, top, left + target_w, top + target_h))

def hex_to_rgb(hex_str, default=(255, 215, 0)):
    try:
        hex_str = hex_str.lstrip('#')
        if len(hex_str) == 6:
            return tuple(int(hex_str[i:i+2], 16) for i in (0, 2, 4))
        elif len(hex_str) == 8:
            return tuple(int(hex_str[i:i+2], 16) for i in (0, 2, 4, 6))
    except Exception:
        pass
    return default

def get_best_font(font_family, size, text=''):
    backend_dir = os.path.dirname(__file__)
    project_root = os.path.abspath(os.path.join(backend_dir, '..'))
    fonts_dirs = [
        os.path.join(backend_dir, 'assets', 'fonts'),
        os.path.join(project_root, 'assets', 'fonts'),
    ]

    font_map = {
        'ponnala': 'Ponnala.ttf',
        'ntr': 'NTR.ttf',
        'potti sreeramulu': 'PottiSreeramulu.ttf',
        'pottisreeramulu': 'PottiSreeramulu.ttf',
        'ramabhadra': 'ramabhadra.ttf',
        'suranna': 'suranna.ttf',
        'gidugu': 'Gidugu.ttf',
        'peddana': 'Peddana-Regular.ttf',
        'dhurjati': 'dhurjati.ttf',
        'noto sans telugu': 'NotoSansTelugu.ttf',
        'gurajada': 'Gurajada.ttf',
        'lakkireddy': 'LakkiReddy.ttf',
        'lakki reddy': 'LakkiReddy.ttf',
        'mallanna': 'mallanna.ttf',
        'mandali': 'Mandali-Regular.ttf',
        'nats': 'NATS.ttf',
        'ramaraja': 'Ramaraja-Regular.ttf',
        'raviprakash': 'RaviPrakash.ttf',
        'ravi prakash': 'RaviPrakash.ttf',
        'sreekrushnadevaraya': 'SreeKrushnadevaraya.ttf',
        'sree krushnadevaraya': 'SreeKrushnadevaraya.ttf',
        'suravaram': 'Suravaram.ttf',
        'syamalaramana': 'SyamalaRamana.ttf',
        'syamala ramana': 'SyamalaRamana.ttf',
        'tenaliramakrishna': 'TenaliRamakrishna-Regular.ttf',
        'tenali ramakrishna': 'TenaliRamakrishna-Regular.ttf',
        'timmana': 'TimmanaRegular.ttf',
    }

    has_unicode = any(ord(c) > 127 for c in (text or ''))
    bundled_fonts = [
        os.path.join(backend_dir, 'assets', 'fonts', 'NotoSansTelugu.ttf'),
        os.path.join(project_root, 'assets', 'fonts', 'NotoSansTelugu.ttf'),
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/freefont/FreeSerif.ttf',
        '/usr/share/fonts/truetype/freefont/FreeSans.ttf'
    ]

    candidates = []
    fam_lower = (font_family or '').strip().lower()

    # 1. Exact bundled Telugu/custom font match (highest priority!)
    if fam_lower in font_map:
        for fd in fonts_dirs:
            fp = os.path.join(fd, font_map[fam_lower])
            if os.path.exists(fp):
                candidates.append(fp)

    # 2. Scan font dirs for partial match
    for fd in fonts_dirs:
        if os.path.exists(fd):
            for fname in os.listdir(fd):
                if fam_lower and fam_lower.replace(' ', '') in fname.lower().replace('-', '').replace(' ', ''):
                    fp = os.path.join(fd, fname)
                    if fp not in candidates:
                        candidates.append(fp)

    if has_unicode:
        for bf in bundled_fonts:
            if bf not in candidates and os.path.exists(bf):
                candidates.append(bf)

    if 'cinzel' in fam_lower or 'tinos' in fam_lower or 'neuton' in fam_lower:
        candidates.extend(["georgia.ttf", "times.ttf", "palatino.ttf", "segoeui.ttf"])
    elif 'playfair' in fam_lower:
        candidates.extend(["georgia.ttf", "times.ttf", "arial.ttf"])
    else:
        candidates.extend(["calibri.ttf", "arial.ttf", "segoeui.ttf", "georgia.ttf"])

    for bf in bundled_fonts:
        if bf not in candidates and os.path.exists(bf):
            candidates.append(bf)

    for fn in candidates:
        try:
            return ImageFont.truetype(fn, max(6, int(size)))
        except Exception:
            continue
    try:
        return ImageFont.load_default(size=max(6, int(size)))
    except Exception:
        try:
            return ImageFont.load_default()
        except Exception:
            return None

def render_text_image(text, font_family, font_size, font_color, align, max_box_w=1600):
    """Render antialiased text onto a tightly-bounded RGBA image, returning (img, w, h)."""
    font = get_best_font(font_family, font_size, text=text)
    dummy_img = Image.new('RGBA', (1, 1), (0, 0, 0, 0))
    dummy_draw = ImageDraw.Draw(dummy_img)

    rgb = hex_to_rgb(font_color, (255, 215, 0))
    fill_color = rgb if len(rgb) == 4 else (*rgb, 255)
    shadow_color = (15, 15, 20, 220)

    # Word wrapping
    words = text.split(' ')
    lines = []
    cur_line = []
    for w in words:
        test_line = ' '.join(cur_line + [w])
        bbox = dummy_draw.textbbox((0, 0), test_line, font=font)
        if bbox[2] - bbox[0] > max_box_w and cur_line:
            lines.append(' '.join(cur_line))
            cur_line = [w]
        else:
            cur_line.append(w)
    if cur_line:
        lines.append(' '.join(cur_line))

    line_height = int(font_size * 1.3)
    measured_widths = [dummy_draw.textbbox((0, 0), l, font=font)[2] - dummy_draw.textbbox((0, 0), l, font=font)[0] for l in lines]
    max_w = max(measured_widths) if measured_widths else 100
    total_w = max_w + 30
    total_h = len(lines) * line_height + 20

    img = Image.new('RGBA', (total_w, total_h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    for i, line in enumerate(lines):
        lw = measured_widths[i]
        if align == 'left':
            lx = 10
        elif align == 'right':
            lx = total_w - 10 - lw
        else: # center
            lx = (total_w - lw) // 2

        ly = 10 + (i * line_height)
        for ox, oy in [(-2, -2), (2, -2), (-2, 2), (2, 2), (3, 3)]:
            draw.text((lx + ox, ly + oy), line, font=font, fill=shadow_color)
        draw.text((lx, ly), line, font=font, fill=fill_color)

    return img, total_w, total_h

def run_ffmpeg_with_progress(cmd, total_duration_sec=60.0):
    """Run FFmpeg and stream live PROGRESS: 0.XX | <step> lines to stdout."""
    print("PROGRESS: 0.38 | Launching accelerated video compositor...", flush=True)

    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        universal_newlines=True,
        bufsize=1
    )

    time_pattern = re.compile(r'time=(\d+):(\d+):(\d+\.\d+)')
    last_reported_pct = 0.40

    err_lines = []
    if proc.stderr:
        for line in proc.stderr:
            err_lines.append(line.strip())
            match = time_pattern.search(line)
            if match:
                hrs, mins, secs = int(match.group(1)), int(match.group(2)), float(match.group(3))
                elapsed = hrs * 3600 + mins * 60 + secs
                ratio = min(1.0, elapsed / max(1.0, total_duration_sec))
                current_pct = 0.40 + (0.55 * ratio)
                if current_pct - last_reported_pct >= 0.04 or current_pct >= 0.94:
                    last_reported_pct = current_pct
                    print(f"PROGRESS: {current_pct:.2f} | Rendering high-definition invitation video...", flush=True)

    proc.wait()
    if proc.returncode != 0:
        err_msg = "\n".join(err_lines[-15:]) if err_lines else "Unknown FFmpeg error"
        raise RuntimeError(f"FFmpeg failed with exit code {proc.returncode}: {err_msg}")

    print("PROGRESS: 0.98 | Finalizing MP4 invitation...", flush=True)

def render_dynamic_invitation(config_path):
    print("PROGRESS: 0.05 | Initializing dynamic rendering engine...", flush=True)

    with open(config_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    backend_dir = os.path.dirname(__file__)
    project_root = os.path.abspath(os.path.join(backend_dir, '..'))
    assets_base = backend_dir if os.path.exists(os.path.join(backend_dir, 'assets')) else project_root
    templates_file = os.path.join(backend_dir, 'data', 'templates.json')

    # Resolve template definition
    template = data.get('template')
    if not template:
        template_id = data.get('templateId', 'tmpl_telugu_chroma_01')
        if os.path.exists(templates_file):
            try:
                with open(templates_file, 'r', encoding='utf-8') as tf:
                    t_list = json.load(tf)
                    for t in t_list:
                        if t.get('id') == template_id:
                            template = t
                            break
            except Exception as e:
                print(f"Warning: Could not read templates.json: {e}")

    if not template:
        template = {
            "id": "tmpl_telugu_chroma_01",
            "canvasWidth": 1920,
            "canvasHeight": 1080,
            "durationSeconds": 102,
            "masterVideoPath": "assets/templates/template_01_green_screen.mp4",
            "textElements": [],
            "imageElements": []
        }

    orig_canvas_w = template.get('canvasWidth', 1920)
    orig_canvas_h = template.get('canvasHeight', 1080)
    # Render at 1280x720 (720p HD) for lightning speed and guaranteed memory safety under 200MB (Render free tier friendly)
    canvas_w = min(1280, orig_canvas_w)
    canvas_h = int(round(orig_canvas_h * (canvas_w / float(orig_canvas_w))))
    scale_factor = canvas_w / float(orig_canvas_w)
    duration = float(template.get('durationSeconds', 102))
    master_video_rel = template.get('masterVideoPath') or template.get('videoUrl') or 'assets/templates/template_01_green_screen.mp4'
    if master_video_rel.startswith('http://') or master_video_rel.startswith('https://'):
        master_video = master_video_rel
    elif os.path.isabs(master_video_rel) and os.path.exists(master_video_rel):
        master_video = master_video_rel
    else:
        candidate1 = os.path.abspath(os.path.join(assets_base, master_video_rel))
        candidate2 = os.path.abspath(os.path.join(project_root, master_video_rel))
        candidate3 = os.path.abspath(os.path.join(assets_base, 'assets', 'templates', os.path.basename(master_video_rel)))
        if os.path.exists(candidate1):
            master_video = candidate1
        elif os.path.exists(candidate2):
            master_video = candidate2
        elif os.path.exists(candidate3):
            master_video = candidate3
        else:
            master_video = candidate1

    # Check for dedicated custom background audio / music track
    audio_source = template.get('audioUrl') or template.get('audioPath') or data.get('audioUrl') or data.get('audioPath')
    custom_audio = None
    if audio_source:
        if audio_source.startswith('http://') or audio_source.startswith('https://'):
            custom_audio = audio_source
        elif os.path.isabs(audio_source) and os.path.exists(audio_source):
            custom_audio = audio_source
        else:
            cand_a1 = os.path.abspath(os.path.join(assets_base, audio_source))
            cand_a2 = os.path.abspath(os.path.join(project_root, audio_source))
            if os.path.exists(cand_a1):
                custom_audio = cand_a1
            elif os.path.exists(cand_a2):
                custom_audio = cand_a2
            else:
                custom_audio = cand_a1

    output_video = data.get('outputVideoPath')
    if not output_video:
        output_video = os.path.join(backend_dir, 'exports', f"output_{os.getpid()}.mp4")
    elif not os.path.isabs(output_video):
        output_video = os.path.abspath(os.path.join(backend_dir, output_video))

    os.makedirs(os.path.dirname(output_video), exist_ok=True)
    temp_dir = os.path.join(os.path.dirname(output_video), f"temp_{os.getpid()}_{int(os.path.getmtime(config_path))}")
    os.makedirs(temp_dir, exist_ok=True)

    ffmpeg_bin = get_ffmpeg_path()
    masks_dir = os.path.join(assets_base, 'assets', 'masks')
    if not os.path.exists(masks_dir):
        masks_dir = os.path.join(project_root, 'assets', 'masks')
    ink_mask_video = os.path.join(masks_dir, 'ink_reveal.mp4')
    brush_mask_video = os.path.join(masks_dir, 'brush_stroke.mp4')

    # Resolve user dynamic text dictionary
    user_data = data.get('userData', data)
    user_photos = data.get('photos', {})

    # Map direct fields if sent via standard form
    direct_photo_fields = ['photo_1', 'photo_2', 'photo_3', 'photo_4', 'photo_5', 'womanPhoto', 'manPhoto', 'photo']
    for pf in direct_photo_fields:
        if data.get(pf):
            user_photos[pf] = data.get(pf)
        if data.get(f"{pf}Path"):
            user_photos[pf] = data.get(f"{pf}Path")

    if 'womanPhoto' in user_photos and 'photo_1' not in user_photos:
        user_photos['photo_1'] = user_photos['womanPhoto']
    if 'manPhoto' in user_photos and 'photo_2' not in user_photos:
        user_photos['photo_2'] = user_photos['manPhoto']

    has_photo = data.get('hasPhoto', True)
    if isinstance(has_photo, str):
        has_photo = has_photo.lower() in ['true', '1', 'yes']

    if has_photo:
        print("PROGRESS: 0.15 | Processing and framing uploaded photographs...", flush=True)
        image_elements = template.get('imageElements', [])
    else:
        print("PROGRESS: 0.15 | Preparing pristine typography & sacred animations (Without Photos)...", flush=True)
        image_elements = []
        user_photos = {}
    text_elements = template.get('textElements', [])

    # Filter chains & inputs
    inputs = ['-thread_queue_size', '16', '-i', master_video]
    filter_chains = []
    input_idx = 1

    master_chroma_enabled = template.get('masterVideoChromaKey')
    if master_chroma_enabled is None:
        tid = str(template.get('id', '')).lower()
        badge = str(template.get('badgeText', '')).lower()
        mv = str(template.get('masterVideoPath', '') or template.get('videoUrl', '')).lower()
        master_chroma_enabled = 'chroma' in tid or 'chroma' in badge or 'green_screen' in mv or 'green' in mv
    elif isinstance(master_chroma_enabled, str):
        master_chroma_enabled = master_chroma_enabled.lower() in ['true', '1', 'yes']

    if master_chroma_enabled:
        chroma_color = (template.get('masterVideoChromaKeyColor') or template.get('chromaKeyColor') or template.get('chroma_key_color') or '#0DAB0D').replace('#', '').upper()
        raw_sim = float(template.get('masterVideoChromaKeySimilarity') or template.get('chromaSimilarity') or template.get('chroma_similarity') or 0.38)
        chroma_sim = 0.38 if raw_sim < 0.15 else min(0.60, max(0.15, raw_sim))
        chroma_blend = float(template.get('masterVideoChromaKeyBlend') or template.get('chromaBlend') or 0.12)
        # 1. Scale and apply colorkey (RGB distance removal) to master video
        filter_chains.append(
            f"[0:v]scale={canvas_w}:{canvas_h}:force_original_aspect_ratio=decrease,pad={canvas_w}:{canvas_h}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=rgba,colorkey=0x{chroma_color}:{chroma_sim:.2f}:{chroma_blend:.2f}[v_master_keyed]"
        )
        # 2. Base canvas for photos
        filter_chains.append(f"color=c=black:s={canvas_w}x{canvas_h}:d={duration:.2f}[v_canvas]")
        current_stream = "v_canvas"
    else:
        filter_chains.append(f"[0:v]scale={canvas_w}:{canvas_h}:force_original_aspect_ratio=decrease,pad={canvas_w}:{canvas_h}:(ow-iw)/2:(oh-ih)/2,setsar=1[v_canvas]")
        current_stream = "v_canvas"

    # 1. Image Elements
    for idx, img_el in enumerate(image_elements):
        field_name = img_el.get('field', f'photo_{idx+1}')
        target_w = max(16, int(round(int(img_el.get('width', 500)) * scale_factor)))
        target_h = max(16, int(round(int(img_el.get('height', 600)) * scale_factor)))
        fit_mode = img_el.get('fit', 'cover')
        st = float(img_el.get('startTime', 0))
        et = float(img_el.get('endTime', duration))
        dur = max(0.5, et - st)
        anim = img_el.get('animationType', 'fade')
        anim_dur = min(dur, float(img_el.get('animationDuration', 1.5)))
        x = int(round(int(img_el.get('x', 0)) * scale_factor))
        y = int(round(int(img_el.get('y', 0)) * scale_factor))
        fade_out = 0.5

        src_path = user_photos.get(field_name) or user_photos.get('photo')
        if not src_path or not os.path.exists(src_path):
            ph = img_el.get('placeholderUrl', '').lstrip('/')
            cand_ph = os.path.join(project_root, ph)
            if os.path.exists(cand_ph):
                src_path = cand_ph
            else:
                cand_default = os.path.join(project_root, 'assets', 'candidate_logo1.png')
                if os.path.exists(cand_default):
                    src_path = cand_default

        out_img_path = os.path.join(temp_dir, f"prep_img_{idx}.png")
        if src_path and os.path.exists(src_path):
            try:
                with Image.open(src_path).convert('RGBA') as raw_img:
                    fitted = fit_image_to_rect(raw_img, target_w, target_h, fit_mode)
                    fitted.save(out_img_path, 'PNG')
            except Exception as e:
                print(f"Error preparing photo {field_name}: {e}")
                Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0)).save(out_img_path, 'PNG')
        else:
            Image.new('RGBA', (target_w, target_h), (0, 0, 0, 0)).save(out_img_path, 'PNG')

        # Add image input with time-offset and smooth fade transitions (memory-safe <180MB)
        inputs.extend(['-thread_queue_size', '16', '-loop', '1', '-t', f"{dur:.2f}", '-i', out_img_path])
        img_input_id = input_idx
        input_idx += 1

        img_filters = "format=rgba"
        if img_el.get('chromaKey') or img_el.get('animationType') == 'chroma_key':
            c_hex = (img_el.get('chromaKeyColor') or '#00FF00').replace('#', '').upper()
            c_sim = float(img_el.get('chromaKeySimilarity') or 0.32)
            c_sim = 0.32 if c_sim < 0.15 else min(0.60, max(0.15, c_sim))
            c_bld = float(img_el.get('chromaKeyBlend') or 0.10)
            img_filters += f",colorkey=0x{c_hex}:{c_sim:.2f}:{c_bld:.2f}"
        img_filters += f",fade=t=in:st=0:d={anim_dur:.2f}:alpha=1,fade=t=out:st={max(0, dur - fade_out):.2f}:d={fade_out:.2f}:alpha=1,setpts=PTS-STARTPTS+{st:.2f}/TB"

        filter_chains.append(
            f"[{img_input_id}:v]{img_filters}[img_timed_{idx}]"
        )
        next_stream = f"v_img_{idx}"
        filter_chains.append(f"[{current_stream}][img_timed_{idx}]overlay={x}:{y}:enable='between(t,{st:.2f},{et:.2f})'[{next_stream}]")
        current_stream = next_stream

    if master_chroma_enabled:
        # Overlay the keyed green-screen master video ON TOP OF the photos so photos reveal through cutouts
        filter_chains.append(f"[{current_stream}][v_master_keyed]overlay=0:0[v_chroma_composite]")
        current_stream = "v_chroma_composite"

    print("PROGRESS: 0.25 | Rendering custom typography & overlays...", flush=True)

    # 2. Text Elements
    for idx, txt_el in enumerate(text_elements):
        field_key = txt_el.get('field', '')
        el_id = txt_el.get('id', '')
        text_val = (user_data.get(el_id) if el_id else None) or (user_data.get(field_key) if field_key else None)
        if not text_val:
            if field_key == 'coupleNames':
                text_val = f"{user_data.get('groomName', 'Sai Krishna')} & {user_data.get('brideName', 'Deepika')}"
            else:
                text_val = txt_el.get('defaultText', '')

        if not text_val:
            continue

        st = float(txt_el.get('startTime', 0))
        et = float(txt_el.get('endTime', duration))
        dur = max(0.5, et - st)
        fi = float(txt_el.get('fadeIn', 0.5))
        fo = float(txt_el.get('fadeOut', 0.5))
        orig_cx = int(float(txt_el.get('x', orig_canvas_w // 2)))
        orig_cy = int(float(txt_el.get('y', orig_canvas_h // 2)))
        cx = int(round(orig_cx * scale_factor))
        cy = int(round(orig_cy * scale_factor))
        font_size = max(6, int(round(float(txt_el.get('fontSize', 40)) * scale_factor)))

        txt_img, bw, bh = render_text_image(
            str(text_val),
            txt_el.get('fontFamily', 'Cinzel'),
            font_size,
            txt_el.get('fontColor', '#FFD700'),
            txt_el.get('textAlign', 'center'),
            max_box_w=int(1600 * scale_factor)
        )
        out_txt_path = os.path.join(temp_dir, f"prep_txt_{idx}.png")
        txt_img.save(out_txt_path, 'PNG')

        align = txt_el.get('textAlign', 'center')
        if align == 'left':
            ox = cx
        elif align == 'right':
            ox = cx - bw
        else:
            ox = cx - (bw // 2)
        oy = cy - (bh // 2)

        # Add text element with precise time offset and smooth animations
        inputs.extend(['-thread_queue_size', '16', '-loop', '1', '-t', f"{dur:.2f}", '-i', out_txt_path])
        txt_input_id = input_idx
        input_idx += 1
        next_stream = f"v_txt_{idx}"

        anim_type = str(txt_el.get('animationType', 'fade')).lower().strip()
        anim_dur = float(txt_el.get('animationDuration', fi))
        if anim_dur <= 0:
            anim_dur = fi

        if anim_type == 'typewriter':
            filter_chains.append(
                f"[{txt_input_id}:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(X,W*min(1,T/{anim_dur:.2f})),alpha(X,Y),0)',fade=t=out:st={max(0, dur - fo):.2f}:d={fo:.2f}:alpha=1,setpts=PTS-STARTPTS+{st:.2f}/TB[txt_timed_{idx}]"
            )
            filter_chains.append(
                f"[{current_stream}][txt_timed_{idx}]overlay={ox}:{oy}:enable='between(t,{st:.2f},{et:.2f})'[{next_stream}]"
            )
        elif anim_type in ['circle_crop', 'circle']:
            filter_chains.append(
                f"[{txt_input_id}:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(hypot(X-W/2,Y-H/2),hypot(W/2,H/2)*min(1,T/{anim_dur:.2f})),alpha(X,Y),0)',fade=t=out:st={max(0, dur - fo):.2f}:d={fo:.2f}:alpha=1,setpts=PTS-STARTPTS+{st:.2f}/TB[txt_timed_{idx}]"
            )
            filter_chains.append(
                f"[{current_stream}][txt_timed_{idx}]overlay={ox}:{oy}:enable='between(t,{st:.2f},{et:.2f})'[{next_stream}]"
            )
        elif anim_type in ['slide', 'slide_up', 'slide_in']:
            filter_chains.append(
                f"[{txt_input_id}:v]format=rgba,fade=t=in:st=0:d={anim_dur:.2f}:alpha=1,fade=t=out:st={max(0, dur - fo):.2f}:d={fo:.2f}:alpha=1,setpts=PTS-STARTPTS+{st:.2f}/TB[txt_timed_{idx}]"
            )
            filter_chains.append(
                f"[{current_stream}][txt_timed_{idx}]overlay={ox}:'if(lt(t-{st:.2f},{anim_dur:.2f}),{oy}+40*(1-(t-{st:.2f})/{anim_dur:.2f}),{oy})':enable='between(t,{st:.2f},{et:.2f})'[{next_stream}]"
            )
        else:
            filter_chains.append(
                f"[{txt_input_id}:v]format=rgba,fade=t=in:st=0:d={fi:.2f}:alpha=1,fade=t=out:st={max(0, dur - fo):.2f}:d={fo:.2f}:alpha=1,setpts=PTS-STARTPTS+{st:.2f}/TB[txt_timed_{idx}]"
            )
            filter_chains.append(
                f"[{current_stream}][txt_timed_{idx}]overlay={ox}:{oy}:enable='between(t,{st:.2f},{et:.2f})'[{next_stream}]"
            )
        current_stream = next_stream

    filter_complex = ';'.join(filter_chains)

    # Audio track resolution: custom background music track takes precedence with smooth end fadeout
    audio_map = ['-map', '0:a?']
    audio_extra_args = []
    if custom_audio:
        inputs.extend(['-thread_queue_size', '16', '-i', custom_audio])
        audio_input_id = input_idx
        input_idx += 1
        audio_map = ['-map', f"{audio_input_id}:a"]
        audio_extra_args = ['-af', f"afade=t=out:st={max(0, duration - 1.5):.2f}:d=1.5"]

    cmd = [
        ffmpeg_bin, '-y',
        *inputs,
        '-filter_complex', filter_complex,
        '-map', f"[{current_stream}]",
        *audio_map,
        *audio_extra_args,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '26',
        '-tune', 'fastdecode',
        '-threads', '2',
        '-filter_threads', '1',
        '-filter_complex_threads', '1',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-t', str(duration),
        output_video
    ]

    try:
        run_ffmpeg_with_progress(cmd, total_duration_sec=duration)
    finally:
        try:
            shutil.rmtree(temp_dir, ignore_errors=True)
        except Exception:
            pass

    print(f"PROGRESS: 1.00 | Rendering successfully finished: {output_video}", flush=True)
    return output_video

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print("Usage: python render_engine.py <config_path>")
        sys.exit(1)

    config_file = sys.argv[1]
    try:
        render_dynamic_invitation(config_file)
        sys.exit(0)
    except Exception as err:
        print(f"RENDER_ERROR: {str(err)}", file=sys.stderr)
        sys.exit(1)
