//! Icône de la zone de notification : le logo C bleu (carré arrondi, chevron blanc) et une pastille
//! d'état en bas à droite (absente au repos). Dessinée à la volée, anticrénelée, à la taille exacte du système.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TrayState {
    Idle,
    Run,
    /// Phase « éteinte » du clignotement pendant un travail en cours (pas de pastille).
    RunOff,
    Err,
    Ok,
}

type Rgb = (u8, u8, u8);

fn hex(v: u32) -> Rgb {
    ((v >> 16) as u8, (v >> 8) as u8, v as u8)
}

fn dist_seg(px: f32, py: f32, ax: f32, ay: f32, bx: f32, by: f32) -> f32 {
    let (dx, dy) = (bx - ax, by - ay);
    let t = (((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)).clamp(0.0, 1.0);
    let (cx, cy) = (ax + t * dx, ay + t * dy);
    ((px - cx).powi(2) + (py - cy).powi(2)).sqrt()
}

fn dist(px: f32, py: f32, cx: f32, cy: f32) -> f32 {
    ((px - cx).powi(2) + (py - cy).powi(2)).sqrt()
}

/// Rend l'icône en RGBA (size × size). `light` : barre des tâches claire (teinte de la pastille).
pub fn render(state: TrayState, light: bool, size: u32) -> Vec<u8> {
    let blue = hex(0x2563eb);
    let white = hex(0xffffff);
    let dot = match (state, light) {
        (TrayState::Idle | TrayState::RunOff, _) => hex(0x000000),
        (TrayState::Run, false) => hex(0xfacc15),
        (TrayState::Err, false) => hex(0xf87171),
        (TrayState::Ok, false) => hex(0x4ade80),
        (TrayState::Run, true) => hex(0xca8a04),
        (TrayState::Err, true) => hex(0xdc2626),
        (TrayState::Ok, true) => hex(0x15803d),
    };
    let has_dot = !matches!(state, TrayState::Idle | TrayState::RunOff);
    let scale = size as f32 / 32.0;
    const SS: u32 = 4;
    const R: f32 = 7.5; // rayon des coins du carré (logo simplifié < 32 px)
    let (dcx, dcy) = (24.6f32, 24.6f32);
    let mut out = vec![0u8; (size * size * 4) as usize];
    for y in 0..size {
        for x in 0..size {
            let (mut r, mut g, mut b, mut n) = (0u32, 0u32, 0u32, 0u32);
            for sy in 0..SS {
                for sx in 0..SS {
                    // coordonnées dans la grille 32 × 32
                    let px = (x as f32 + (sx as f32 + 0.5) / SS as f32) / scale;
                    let py = (y as f32 + (sy as f32 + 0.5) / SS as f32) / scale;
                    // carré arrondi plein bord
                    let qx = (px - 16.0).abs() - (16.0 - R);
                    let qy = (py - 16.0).abs() - (16.0 - R);
                    let in_sq = qx.max(0.0).hypot(qy.max(0.0)) + qx.max(qy).min(0.0) <= R;
                    let in_chev = dist_seg(px, py, 7.5, 9.5, 14.0, 16.0) <= 2.0
                        || dist_seg(px, py, 14.0, 16.0, 7.5, 22.5) <= 2.0;
                    let in_bar = (16.0..=25.5).contains(&px) && (19.5..=23.5).contains(&py);
                    let d = dist(px, py, dcx, dcy);
                    let c = if has_dot && d <= 5.4 {
                        Some(dot)
                    } else if has_dot && d <= 7.4 {
                        None // anneau évidé autour de la pastille
                    } else if in_sq && (in_chev || in_bar) {
                        Some(white)
                    } else if in_sq {
                        Some(blue)
                    } else {
                        None
                    };
                    if let Some((cr, cg, cb)) = c {
                        r += cr as u32;
                        g += cg as u32;
                        b += cb as u32;
                        n += 1;
                    }
                }
            }
            let i = ((y * size + x) * 4) as usize;
            if n > 0 {
                out[i] = (r / n) as u8;
                out[i + 1] = (g / n) as u8;
                out[i + 2] = (b / n) as u8;
                out[i + 3] = (n * 255 / (SS * SS)) as u8;
            }
        }
    }
    out
}
