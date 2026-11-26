export type TreeKind = 'round' | 'autumn' | 'rock' | 'pine' | 'dusk';
export interface Biome {
  name: string;
  land: [string, string, string, string]; // base, escuro, claro, detalhe
  sand: string; shore: string; deep: string; shallow: string; foam: string; road: string;
  tree: TreeKind; trees: string[][]; roofs: [string, string][];
  style: 'grass' | 'canyon' | 'snow' | 'dusk';
}

export const BIOMES: Biome[] = [
  {
    name: 'VALE VERDE', land: ['#4c8a36', '#3b712b', '#66a447', '#8fc25c'], sand: '#d8c58e', shore: '#a89462',
    deep: '#1b5c86', shallow: '#3c9eb4', foam: '#dff6ff', road: '#3c3d42', tree: 'round',
    trees: [['#1d5524', '#2e7a32', '#5ba547'], ['#24602a', '#3a8a36', '#74b852'], ['#17462a', '#276a3a', '#4f9a56']],
    roofs: [['#c0563a', '#8e3a26'], ['#d9d2c4', '#a8a092'], ['#5a6a8a', '#3e4a66']], style: 'grass',
  },
  {
    name: 'OUTONO DOURADO', land: ['#8b7c3c', '#6f6230', '#a4934e', '#c2ad60'], sand: '#dcc28a', shore: '#a68c5c',
    deep: '#215676', shallow: '#4991a4', foam: '#e8f4f0', road: '#45403c', tree: 'autumn',
    trees: [['#7a2e10', '#b8521a', '#e89a3a'], ['#8a1e14', '#c0361e', '#ee7a4a'], ['#6a5a14', '#a8901e', '#e0c84a']],
    roofs: [['#7a4a2a', '#5a3420'], ['#c9b89a', '#9a8a6e'], ['#8e2e22', '#6a2018']], style: 'grass',
  },
  {
    name: 'CÂNION VERMELHO', land: ['#b5663a', '#92502c', '#cd8352', '#e2a46c'], sand: '#ebcb94', shore: '#b08a5c',
    deep: '#1d6a7a', shallow: '#4cb0a6', foam: '#e6fff6', road: '#5a4a40', tree: 'rock',
    trees: [['#5e3e2c', '#86604a', '#b48a68'], ['#6e4632', '#946a50', '#c49a72'], ['#4e5a2a', '#6e7a34', '#9aa84a']],
    roofs: [['#d8c4a0', '#b09c78'], ['#a86a44', '#80502e'], ['#e0d8c8', '#b8b0a0']], style: 'canyon',
  },
  {
    name: 'INVERNO GELADO', land: ['#dfe8ef', '#bccbd8', '#f5f9fc', '#ffffff'], sand: '#c4d2dc', shore: '#9aaebe',
    deep: '#1c4a74', shallow: '#5c9ec4', foam: '#ffffff', road: '#4a5058', tree: 'pine',
    trees: [['#163a2c', '#24553e', '#eaf3f8'], ['#1a4232', '#2c5e44', '#ffffff'], ['#12322a', '#20503c', '#dce8f0']],
    roofs: [['#f4f8fb', '#c8d4de'], ['#f0f4f8', '#bcc8d4']], style: 'snow',
  },
  {
    name: 'CREPÚSCULO', land: ['#3b3a5c', '#2c2a48', '#4e4c74', '#6c5f90'], sand: '#8c7a8e', shore: '#6a5a70',
    deep: '#182858', shallow: '#3e5a9c', foam: '#cfc0ff', road: '#26242e', tree: 'dusk',
    trees: [['#18223c', '#263458', '#4a6490'], ['#1c1e3a', '#2e3060', '#6a5aa0'], ['#14283a', '#1e3e58', '#3e7090']],
    roofs: [['#4a3a5a', '#30263e'], ['#5a4a3a', '#3a3026']], style: 'dusk',
  },
];
