import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 1. Fetch registered users from Supabase Auth
    const { data: authData, error: authErr } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: 500 });
    }

    const authUsers = authData?.users || [];

    // 2. Fetch profiles table
    const { data: profileRows } = await supabase.from('profiles').select('*');
    const profilesMap: Record<string, any> = {};
    for (const p of profileRows || []) {
      profilesMap[p.id] = p;
    }

    // 3. Fetch video generations / downloads from invitation_generations
    const { data: genRows } = await supabase
      .from('invitation_generations')
      .select('id, user_id, template_id, title, couple_names, status, output_video_url, thumbnail_url, user_data, created_at, completed_at')
      .order('created_at', { ascending: false });

    const allGenerations = (genRows || []).map((g: any) => ({
      id: g.id,
      userId: g.user_id,
      templateId: g.template_id,
      title: g.title || g.couple_names || 'Invitation Video',
      coupleNames: g.couple_names || '',
      status: g.status,
      videoUrl: g.output_video_url || '',
      thumbnailUrl: g.thumbnail_url || '',
      contactPhone: g.user_data?.contactPhone || g.user_data?.phone || '',
      createdAt: g.created_at,
      completedAt: g.completed_at,
    }));

    const now = Date.now();
    const customers = authUsers.map((u: any) => {
      const meta = u.user_metadata || {};
      const prof = profilesMap[u.id] || {};
      const bannedUntil = u.banned_until ? new Date(u.banned_until).getTime() : 0;
      const isBanned = Boolean(
        (bannedUntil && bannedUntil > now) ||
          meta.is_banned === true ||
          prof.is_banned === true
      );

      const userPhone = String(meta.phone || prof.phone || prof.phone_number || u.phone || '').trim();
      const username = String(meta.username || prof.username || (u.email ? u.email.split('@')[0] : '')).trim();
      const fullName = String(meta.full_name || prof.full_name || username || 'Customer').trim();

      const userGens = allGenerations.filter(
        (g: any) =>
          (g.userId && g.userId === u.id) ||
          (userPhone && g.contactPhone && g.contactPhone === userPhone)
      );

      return {
        id: u.id,
        fullName,
        username,
        phone: userPhone,
        email: u.email || prof.email || '',
        role: prof.role || 'customer',
        isBanned,
        bannedUntil: u.banned_until || null,
        downloadsCount: userGens.length,
        completedDownloadsCount: userGens.filter((g: any) => g.status === 'completed').length,
        generations: userGens,
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
      };
    });

    // Enrich allGenerations with customer names where matched
    const userLookup: Record<string, { fullName: string; phone: string }> = {};
    for (const c of customers) {
      userLookup[c.id] = { fullName: c.fullName, phone: c.phone };
    }

    const enrichedGenerations = allGenerations.map((g: any) => ({
      ...g,
      customerName: (g.userId && userLookup[g.userId]?.fullName) || 'Guest / Direct User',
      customerPhone: (g.userId && userLookup[g.userId]?.phone) || g.contactPhone || '',
    }));

    return NextResponse.json({
      count: customers.length,
      customers,
      allGenerations: enrichedGenerations,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

