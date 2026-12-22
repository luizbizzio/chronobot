export function giftThanks(gift) {
  const clean = (value, fallback, max) => String(value || fallback).replace(/[\r\n<>]/g, ' ').replace(/\s+/g,' ').trim().slice(0,max);
  const name = clean(gift.user?.name || gift.user?.handle, 'amigo', 40).replace(/^@/,'');
  const present = clean(gift.name, 'presente', 70);
  return `Obrigado, ${name}, pelo presente ${present}! Você recarregou minha felicidade!`;
}
