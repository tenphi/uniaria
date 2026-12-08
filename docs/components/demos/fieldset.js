// The billing address is the shipping one until the checkbox in the legend
// is cleared: the checkbox stays usable while the set is disabled, as it
// sits in the set's legend.
const billing = document.getElementById('billing');
const same = document.getElementById('same');

same.addEventListener('selectedchange', (event) => {
  billing.isDisabled = event.detail;
});
