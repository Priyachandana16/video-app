import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const id = params.id;
    const body = await request.json();
    const isBanned = Boolean(body.isBanned);

    const { data: userRes, error: fetchErr } = await supabase.auth.admin.getUserById(id);
    if (fetchErr || !userRes?.user) {
      return NextResponse.json({ error: fetchErr?.message || 'Customer not found' }, { status: 404 });
    }

    const existingMeta = userRes.user.user_metadata || {};

    const { error: updErr } = await supabase.auth.admin.updateUserById(id, {
      ban_duration: isBanned ? '876000h' : 'none',
      user_metadata: {
        ...existingMeta,
        is_banned: isBanned,
        banned_at: isBanned ? new Date().toISOString() : null,
      },
    });

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    // Best-effort sync to profiles if row/columns exist
    try {
      await supabase
        .from('profiles')
        .update({ is_banned: isBanned, updated_at: new Date().toISOString() })
        .eq('id', id);
    } catch (_) {}

    return NextResponse.json({
      success: true,
      id,
      isBanned,
      message: isBanned ? 'Customer has been banned' : 'Customer has been unbanned',
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

