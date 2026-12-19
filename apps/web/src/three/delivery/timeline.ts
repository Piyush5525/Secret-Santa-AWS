/** The delivery film's six scenes, in seconds. Shared by the 3D director and the DOM captions. */
export const FILM_LENGTH = 58;

export const SCENES = [
  { id: 'workshop', start: 0, title: 'The workshop', caption: 'Your gift appears on Santa’s workbench.' },
  { id: 'packing', start: 7, title: 'Into the stocking', caption: 'Tucked into a red stocking, tied with gold.' },
  { id: 'santa', start: 17, title: 'Santa arrives', caption: 'Ho ho ho! Santa comes to collect it.' },
  { id: 'flight', start: 28, title: 'Through the night', caption: 'Up and away over the sleeping village…' },
  { id: 'doorstep', start: 40, title: 'The doorstep', caption: 'Set down gently on the doorstep.' },
  { id: 'doorbell', start: 50, title: 'Ding-dong', caption: 'One ring of the bell, a wave, and he’s gone.' },
] as const;

export const sceneAt = (t: number) => {
  let i = 0;
  while (i < SCENES.length - 1 && t >= SCENES[i + 1].start) i++;
  return i;
};
