import sharp from 'sharp';
import { FILM, filmTable } from '../../lib/landing-film';
/** Soap-film colours, computed by the thin-film solver when the site is built. */
export const GET = async () => new Response(new Uint8Array(await sharp(filmTable(), { raw: { width: FILM.width, height: FILM.height, channels: 3 } }).png().toBuffer()), { headers: { 'content-type': 'image/png' } });
