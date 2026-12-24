import type { Modul } from '../modul';
import { cikti } from './cikti';
import { imza } from './imza';
import { isaret } from './isaret';
import { koruma } from './koruma';
import { sayfalar } from './sayfalar';

/** Sırası sabit: her belge çizilişinde kancaları bu sırayla çağrılır. */
export const moduller: Modul[] = [sayfalar, isaret, imza, koruma, cikti];
