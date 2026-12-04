// Настройки подключения к серверу (Supabase).
// Пока поля пустые — приложение работает в ДЕМО-режиме (данные только на этом устройстве).
// Когда заполните — приложение станет рабочим. Демо по-прежнему откроется по ссылке с ?demo
// (например, app/index.html?demo), а вернуться к рабочему режиму — ?live.
//
// Сюда вставляется ТОЛЬКО публичный ключ (anon / publishable). Он виден всем, это нормально:
// доступ защищают правила в базе (supabase/schema.sql).
// Секретный ключ (service_role / secret) сюда НИКОГДА не вставлять.
window.QALMASYN_CONFIG = {
  supabaseUrl: 'https://tuhbxdswcwhghmbnjmop.supabase.co',      // например: https://abcdefgh.supabase.co
  supabaseAnonKey: 'sb_publishable_5T9NfqxfHflW55PWV66hBg_TmnCDQSq',
  // WhatsApp Bereke Box для связи с заведениями (кнопка «Написать нам»), формат +77011234567
  adminWhatsapp: '',  // длинная строка: eyJhbGciOi... или sb_publishable_...
};
