import * as THREE from 'three';

export interface CharacterMaterialSet {
  bodyVinyl: THREE.MeshPhysicalMaterial;
  limbVinyl: THREE.MeshPhysicalMaterial;
  shoeUpper: THREE.MeshPhysicalMaterial;
  shoeSole: THREE.MeshStandardMaterial;
  jointSeam: THREE.MeshStandardMaterial;
  scarfPreview: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createCharacterMaterialSet(): CharacterMaterialSet {
  // Smooth collectible white vinyl toy figurine body
  const bodyVinyl = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FDFDFB'),
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.58,
    clearcoatRoughness: 0.14,
    sheen: 0.28,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color('#FFFFFF'),
    envMapIntensity: 1.05,
  });

  // Slightly softer satin finish on limbs to subtly separate silhouette reads
  const limbVinyl = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F8F8F4'),
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.92,
  });

  // Cute rounded toy shoe upper (still pure white, higher gloss)
  const shoeUpper = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFFFF'),
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.1,
  });

  // Distinct matte rubber sole for >= 0.25 roughness contrast
  const shoeSole = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E3E6EC'),
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.5,
  });

  // Soft pearl-gray joint collar accent
  const jointSeam = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ECEEF3'),
    roughness: 0.48,
    metalness: 0.04,
  });

  // Optional wardrobe preview scarf material (hidden unless wardrobe color preview is enabled)
  const scarfPreview = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FF5A6E'),
    roughness: 0.55,
    metalness: 0.05,
  });

  return {
    bodyVinyl,
    limbVinyl,
    shoeUpper,
    shoeSole,
    jointSeam,
    scarfPreview,
    dispose: () => {
      bodyVinyl.dispose();
      limbVinyl.dispose();
      shoeUpper.dispose();
      shoeSole.dispose();
      jointSeam.dispose();
      scarfPreview.dispose();
    },
  };
}
