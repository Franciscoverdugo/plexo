/* El frente va primero. Los archivos llegan en orden alfabético y «Bottom» quedaba antes que «Top»: la ficha abría por el reverso. */
const atras = d => { try { return /^(reverso|cara b|cara 2)$/i.test((JSON.parse(d.credit || '{}') || {}).label || ''); } catch { return false; } };
module.exports = l => l.slice().sort((a, b) => atras(a) - atras(b)); // el orden se conserva entre las demás
