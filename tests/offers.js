// Sign-up texts we wrote by hand, with the terms a careful person would note down. Written before terms.js.
// price: what is charged after any trial. null means the text does not say. everyDays: 30, 90 or 365.
const T = (text, price, everyDays, trialPrice, trialDays) => ({ text, want: { price, everyDays, trialPrice, trialDays } });
module.exports = {
  practice: [
    T('Try Photo Magic for 7 days at ₹99, then ₹199 per month. Cancel anytime.', 199, 30, 99, 7),
    T('Start your 14-day free trial. After the trial, you will be charged ₹499/month.', 499, 30, 0, 14),
    T('Film Stream Premium ₹299 per month. AutoPay limit up to ₹5,000.', 299, 30, null, null),
    T('Get 1 month free! Renews automatically at Rs. 1,499 per year.', 1499, 365, 0, 30),
    T('₹1 for the first 3 days. Set up AutoPay to continue enjoying Premium.', null, 30, 1, 3),
    T('Annual plan: INR 999/year. Save ₹789 compared to monthly.', 999, 365, null, null),
    T('Free for 30 days. Thereafter Rs 149 monthly will be debited from your account.', 149, 30, 0, 30),
    T('Join today for just ₹2! 5-day trial, followed by ₹699 every 3 months.', 699, 90, 2, 5),
    T('Start free trial. Auto-renews. T&C apply.', null, 30, 0, null),
    T('Was ₹999, now only ₹399/mo. Billed monthly by UPI AutoPay.', 399, 30, null, null),
  ],
  heldOut: [
    T('Pay ₹49 today for a 7-day trial and ₹1,999 a month from day 8.', 1999, 30, 49, 7),
    T('Enjoy two weeks free, then Rs.249/month until you cancel.', 249, 30, 0, 14),
    T('Music Box Student: ₹59 monthly.', 59, 30, null, null),
    T('Your plan renews yearly at ₹2,999. First 10 days are free.', 2999, 365, 0, 10),
    T('Unlock all lessons for ₹5. 3 day trial. Mandate amount up to ₹15,000.', null, 30, 5, 3),
    T('₹199/month after a 1 month trial at ₹29.', 199, 30, 29, 30),
    T('Pay Rs 1,200 every quarter. No joining fee. Worth ₹2,000.', 1200, 90, null, null),
    T('Free trial ends in 7 days. Subscription charges will apply.', null, 30, 0, 7),
    T('Cloud Space 200 GB, ₹210 per month (incl. GST), billed on the 5th.', 210, 30, null, null),
    T('पहले 7 दिन ₹1, फिर ₹299 हर महीने।', 299, 30, 1, 7),
  ],
};
