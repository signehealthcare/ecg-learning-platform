import type { EcgSpec } from '../ecg/model';
import type { LeadName } from '../ecg/types';

export interface EcgView {
  spec: EcgSpec;
  mode: 'strip' | '12lead';
  leads?: LeadName[];
  caption: string;
  label?: string; // tab label when a topic has several ECGs
}

export interface Question {
  id: string;
  q: string;
  options: string[];
  answer: number;
  explain: string;
  ecg?: EcgView;
}

export interface Topic {
  id: string;
  module: string;
  title: string;
  summary: string;
  minutes: number;
  ecgs: EcgView[];
  heart?: boolean;          // show the linked 3D heart
  heartLead?: LeadName;
  essentials: string[];
  criteria?: string[];
  mimics?: string[];
  management?: { points: string[]; source: string };
  advanced: string[];
  pearls?: string[];
  quiz: Question[];
  sources: { label: string; url?: string }[];
  litfl?: string;
}

export interface Module {
  id: string;
  n: number;
  title: string;
  blurb: string;
  objectives: string[];
  topics: string[];       // built topic ids
  soon: string[];         // planned topics not yet written
}
