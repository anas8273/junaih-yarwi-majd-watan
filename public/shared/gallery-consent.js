(function () {
  'use strict';

  var choice = document.getElementById('isPublicCheck');
  if (!choice) return;
  var group = document.getElementById('publicNameGroup');
  var alias = document.getElementById('publicName');
  var preview = document.getElementById('galleryNamePreview');
  var mode = document.body.dataset.galleryMode;
  choice.disabled = mode === 'private_only';
  choice.required = mode === 'public_only';

  function update() {
    var publish = choice.checked && !choice.disabled;
    group.hidden = !publish;
    group.style.display = publish ? '' : 'none';
    if (publish) {
      preview.textContent = 'الاسم الذي سيظهر في المعرض: ' + (alias.value.trim() || 'مشاركة مدرسية');
    } else if (choice.required) {
      preview.textContent = 'تستقبل هذه المدرسة مشاركات للمعرض العام. اختاري العرض أعلاه إذا رغبتِ في الإرسال.';
    } else {
      preview.textContent = 'ستُحفظ المشاركة للمدرسة، وسيظهر اسمكِ الكامل في شهادتكِ.';
    }
  }

  choice.addEventListener('change', update);
  alias.addEventListener('input', update);
  window.addEventListener('pageshow', update);
  update();
})();
