document.getElementById('form').onsubmit = async e => {
  e.preventDefault();
  const form = e.target, error = document.getElementById('error'), button = form.querySelector('button');
  button.disabled = true;
  error.textContent = '';
  try {
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.email.value, password: form.password.value }) });
    if (res.ok) { location.replace('/'); return; }
    error.textContent = (await res.json()).error;
  } catch { error.textContent = 'Không kết nối được máy chủ'; }
  button.disabled = false;
};
