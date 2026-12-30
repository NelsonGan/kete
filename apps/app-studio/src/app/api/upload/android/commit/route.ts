import { NextRequest, NextResponse } from 'next/server';
import { androidSessions, androidEditCommit, androidEditDelete, keepPlay, releasePlay } from '../../_lib';

/**
 * Commits the edit, which is what makes everything uploaded during the session
 * show up in Play Console as a draft. A failed commit discards the edit rather
 * than leaving it open, and so does `discard`, for a run that failed or was cancelled.
 */
export async function POST(req: NextRequest) {
  const { sessionId, discard } = await req.json() as { sessionId: string; discard?: boolean };

  const session = androidSessions.get(sessionId);
  if (!session) return NextResponse.json({ error: 'No such edit session.' }, { status: 410 });

  keepPlay();
  if (discard) {
    await androidEditDelete(session.editId);
    androidSessions.delete(sessionId);
    releasePlay();
    return NextResponse.json({ ok: true, discarded: true });
  }

  try {
    await androidEditCommit(session.editId);
    androidSessions.delete(sessionId);
    releasePlay();
    console.log(`[Android] edit ${session.editId} committed`);
    return NextResponse.json({ ok: true, editId: session.editId });
  } catch (err) {
    await androidEditDelete(session.editId);
    androidSessions.delete(sessionId);
    releasePlay();
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[Android commit]', msg);
    return NextResponse.json({ error: `${msg} (edit discarded)` }, { status: 500 });
  }
}
