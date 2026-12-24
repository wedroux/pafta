import type { Modul } from '../modul';
import { ceviri } from './ceviri';
import { cikti } from './cikti';
import { duzelt } from './duzelt';
import { imza } from './imza';
import { isaret } from './isaret';
import { koruma } from './koruma';
import { olcum } from './olcum';
import { perde } from './perde';
import { sayfalar } from './sayfalar';

/** Sırası sabit: her belge çizilişinde kancaları bu sırayla çağrılır. */
export const moduller: Modul[] = [sayfalar, isaret, imza, duzelt, koruma, cikti, olcum, ceviri, perde];
