window.ggMenu(document.getElementById('ow-menu-btn'), document.getElementById('ow-mobile-nav'), 'open', false);
document.querySelectorAll('.site-location').forEach(function (root) {
  window.ggMenu(root.querySelector('.lb-menu-button'), root.querySelector('.lb-mobile-nav'), 'open', false);
});
