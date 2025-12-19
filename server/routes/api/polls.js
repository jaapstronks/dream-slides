import fs from 'node:fs/promises';
import path from 'node:path';
import {
  badRequest,
  json,
  methodNotAllowed,
  notFound,
  serveJson,
} from '../../utils/http.js';
import {
  attachPollSseClient,
  getPollResults,
  recordPollVote,
} from '../../storage/polls.js';

const DEF_TTL_MS = 2_000;
const defCache = new Map(); // pollId -> { def, at }

function presentationsDir(repoRoot) {
  return path.join(repoRoot, 'server', 'data', 'presentations');
}

async function readJsonIfExists(p) {
  try {
    const raw = await fs.readFile(p, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function extractOptions(content) {
  const o1 = typeof content?.option1 === 'string' ? content.option1.trim() : '';
  const o2 = typeof content?.option2 === 'string' ? content.option2.trim() : '';
  const o3 = typeof content?.option3 === 'string' ? content.option3.trim() : '';
  const o4 = typeof content?.option4 === 'string' ? content.option4.trim() : '';
  return [o1, o2, o3, o4].filter((s) => !!s);
}

async function findPollDefinition(repoRoot, pollId) {
  const id = String(pollId || '').trim();
  if (!id) return null;

  const cached = defCache.get(id);
  if (cached && Date.now() - cached.at < DEF_TTL_MS) return cached.def;

  const dir = presentationsDir(repoRoot);
  await fs.mkdir(dir, { recursive: true });
  const files = await fs.readdir(dir);
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    const full = path.join(dir, f);
    const pres = await readJsonIfExists(full);
    if (!pres?.slides || !Array.isArray(pres.slides)) continue;
    for (const s of pres.slides) {
      if (!s || typeof s !== 'object') continue;
      if (s.type !== 'poll-slide') continue;
      const pid = typeof s?.content?.pollId === 'string' ? s.content.pollId.trim() : '';
      if (!pid || pid !== id) continue;
      const question =
        typeof s?.content?.question === 'string' ? s.content.question.trim() : '';
      const options = extractOptions(s?.content || {});
      const def = {
        pollId: id,
        presentationId: String(pres.id || ''),
        slideId: String(s.id || ''),
        question,
        options,
      };
      defCache.set(id, { def, at: Date.now() });
      return def;
    }
  }
  defCache.set(id, { def: null, at: Date.now() });
  return null;
}

export async function handlePollsPublic({ repoRoot, req, res, url }) {
  const baseMatch = url.pathname.match(/^\/api\/polls\/([^/]+)$/);
  if (baseMatch) {
    const pollId = baseMatch[1];
    if (req.method === 'GET') {
      const def = await findPollDefinition(repoRoot, pollId);
      if (!def) return notFound(res);
      // Keep it tight: only what the audience needs.
      serveJson(res, 200, {
        pollId: def.pollId,
        question: def.question,
        options: def.options,
      });
      return true;
    }
    return methodNotAllowed(res, ['GET']);
  }

  const resultsMatch = url.pathname.match(/^\/api\/polls\/([^/]+)\/results$/);
  if (resultsMatch) {
    const pollId = resultsMatch[1];
    if (req.method === 'GET') {
      const def = await findPollDefinition(repoRoot, pollId);
      if (!def) return notFound(res);
      const r = await getPollResults(repoRoot, pollId, def.options.length);
      if (!r) return notFound(res);
      serveJson(res, 200, { pollId, ...r });
      return true;
    }
    return methodNotAllowed(res, ['GET']);
  }

  const eventsMatch = url.pathname.match(/^\/api\/polls\/([^/]+)\/events$/);
  if (eventsMatch && req.method === 'GET') {
    const pollId = eventsMatch[1];
    const def = await findPollDefinition(repoRoot, pollId);
    if (!def) return notFound(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('\n');
    await attachPollSseClient(repoRoot, pollId, res, def.options.length);
    return true;
  }

  const answerMatch = url.pathname.match(/^\/api\/polls\/([^/]+)\/answer$/);
  if (answerMatch) {
    const pollId = answerMatch[1];
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);

    const def = await findPollDefinition(repoRoot, pollId);
    if (!def) return notFound(res);
    if (!def.options.length) return badRequest(res, 'Poll has no options');

    const body = await json(req);
    const voterId = typeof body?.voterId === 'string' ? body.voterId : '';
    const optionIndex = Number(body?.optionIndex ?? NaN);

    const result = await recordPollVote(repoRoot, pollId, {
      voterId,
      optionIndex,
      optionCount: def.options.length,
    });

    if (!result.ok) {
      if (result.reason === 'already_voted') {
        serveJson(res, 409, { error: 'already_voted', pollId, results: result.results });
        return true;
      }
      if (result.reason === 'bad_option' || result.reason === 'bad_voter') {
        return badRequest(res, result.reason);
      }
      return notFound(res);
    }
    serveJson(res, 200, { ok: true, pollId, results: result.results });
    return true;
  }

  return false;
}








