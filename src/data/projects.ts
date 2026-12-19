export const GITHUB = 'https://github.com/Mutyam3/';
export type Project = { repo: string; title: string; desc: string; tag: string; icon: string; post?: string };
export const projects: Project[] = [
  { repo: 'Deep-Learning-and-Computer-Vision-Mini-Project', title: 'Plant disease detection', desc: 'A CNN that classifies leaf photos into 38 crop and disease classes, with a data pipeline that splits by source image.', tag: 'Deep Learning', icon: 'leaf' },
  { repo: 'MCAD-Project', title: 'MCAD cyberattack detector', desc: 'Machine-learning detection of eight attack types in software-defined networks for healthcare, with a Flask demo.', tag: 'Machine Learning', icon: 'shield' },
  { repo: 'LifeVsion-Project', title: 'LifeVision', desc: 'Surgical-instrument detection with a custom YOLOv4 model, streamed live from Flask with an information overlay.', tag: 'Computer Vision', icon: 'target' },
  { repo: 'Advanced-Programming-Lab03', title: 'TensorFlow vs PyTorch', desc: 'The same small network in both frameworks, with TensorFlow Lite and ONNX export.', tag: 'Deep Learning', icon: 'pair' },
  { repo: 'customer-relationship-management-app', title: 'Lead-tracking CRM', desc: 'A MERN app for logging course enquiries and follow-ups.', tag: 'Full Stack', icon: 'table' },
  { repo: 'Edge-Device-Architecture-Case-Study', title: 'Two-player Pac-Man over CAN', desc: 'Two Raspberry Pi boards sharing one game over a CAN bus: protocol, timing model and software architecture.', tag: 'Embedded', icon: 'bus', post: '/posts/two-player-pacman-over-can-edge-device/' },
];
export const icons: Record<string, string> = {
  leaf: '<path d="M12 52C12 24 32 10 54 10C54 34 40 54 12 52Z"/><path d="M12 52L38 26"/>',
  shield: '<path d="M32 8L52 16V32C52 44 43 53 32 57C21 53 12 44 12 32V16Z"/><path d="M23 32L30 39L42 24"/>',
  target: '<circle cx="32" cy="32" r="13"/><path d="M32 6V19M32 45V58M6 32H19M45 32H58"/>',
  pair: '<rect x="6" y="18" width="21" height="28" rx="3"/><rect x="37" y="18" width="21" height="28" rx="3"/><path d="M27 32H37M33 28L37 32L33 36"/>',
  table: '<rect x="10" y="12" width="44" height="40" rx="3"/><path d="M10 25H54M26 25V52"/>',
  bus: '<rect x="6" y="8" width="20" height="16" rx="3"/><rect x="38" y="40" width="20" height="16" rx="3"/><path d="M16 24V32H48V40"/>',
};
