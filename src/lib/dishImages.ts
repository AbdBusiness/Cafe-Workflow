export function getDishImage(category: string, name: string): string {
  const text = `${category} ${name}`.toLowerCase();
  if (text.includes('coffee') || text.includes('frappe') || text.includes('americano') || text.includes('brew')) {
    return '/images/cold-coffee.jpg';
  }
  if (text.includes('sandwich') || text.includes('fries') || text.includes('wrap') || text.includes('bite')) {
    return '/images/sandwich.jpg';
  }
  if (text.includes('pizza') || text.includes('pasta') || text.includes('pesto') || text.includes('main')) {
    return '/images/mains.jpg';
  }
  return '/images/hero-cafe.jpg';
}
