$(document).ready(function(){
  $('.embeditem').each(function() {
    if ($(this).data('embed-width') !== "360")
    {
      var fixedValue = $(this).data('embed-width');
      $(this).css('max-width', fixedValue).css('height', 'auto').css('margin','0 auto');
    }
  });
  $('#posts > .entry, .spost, .mpost, .with-link').on('click', function() {
    window.location = $(this).find('a').first().attr('href');
    return false;
  });
  var $faqItems = $('#faqs .faq');
  if (window.location.hash != '') {
      var getFaqFilterHash = window.location.hash;
      var hashFaqFilter = getFaqFilterHash.split('#');
      if ($faqItems.hasClass(hashFaqFilter[1])) {
          $('.grid-filter li').removeClass('activeFilter');
          $('[data-filter=".' + hashFaqFilter[1] + '"]').parent('li').addClass('activeFilter');
          var hashFaqSelector = '.' + hashFaqFilter[1];
          $faqItems.css('display', 'none');
          if (hashFaqSelector != 'all') {
              $(hashFaqSelector).fadeIn(500);
          } else {
              $faqItems.fadeIn(500);
          }
      }
  }
  $('.grid-filter a').on('click', function () {
      $('.grid-filter li').removeClass('activeFilter');
      $(this).parent('li').addClass('activeFilter');
      var faqSelector = $(this).attr('data-filter');
      $faqItems.css('display', 'none');
      if (faqSelector != 'all') {
          $(faqSelector).fadeIn(500);
      } else {
          $faqItems.fadeIn(500);
      }
      return false;
  });
});
$('.iframe-square iframe').each(function(){
  var width = $(this).attr('width');
  $(this).css('width', width);
});
$(function() {
  $('.container > div.rteEditor > div > div').each(function() {
      $(this).contents().wrapAll("<p>").parent().unwrap();
  });
});

