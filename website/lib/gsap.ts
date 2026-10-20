'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { TextPlugin } from 'gsap/TextPlugin';

// Register once, on the client. Only code that needs GSAP straight away imports it from here (ThanksFx); the
// site's scroll effects load it lazily through lib/gsap-lazy.ts, with the same plugins and defaults.
if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger, SplitText, TextPlugin, useGSAP);
  gsap.defaults({ ease: 'power3.out', duration: 0.8 });
}

export { MQ } from './mq';
export { gsap, ScrollTrigger, SplitText, useGSAP };
