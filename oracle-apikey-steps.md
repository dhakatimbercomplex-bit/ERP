# Oracle Cloud — API Key ও Config তৈরি (CLI চালানোর জন্য)

তোমার কাজ শুধু এই ৬টা ধাপ — ২ মিনিটের কাজ।

---

## ধাপ ১: Oracle Console খোলো
- Browser-এ https://cloud.oracle.com খোলো
- `dhakatimbercomplex@gmail.com` দিয়ে login করো

## ধাপ ২: My Profile খোলো
- Console-র **ডান-উপরে** username icon (`dhakatimbercomplex`) -এ ক্লিক করো
- **My Profile and User Settings** খুলবে

## ধাপ ৩: API Keys section
- **User** tab-এ থাকো
- নিচের দিকে **API Keys** section-এ **Add Public Key** বাটনে ক্লিক করো

## ধাপ ৪: Public Key paste করো
- **Public Key** box-এ নিচের পুরো লাইনটা paste করো:

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJbSs6LF7KOVks8ZS2FQEvfnPF69aL1zcRp029nGzKi8 dhakatimber-oracle
```

- **Key fingerprint** অটো ভরে যাবে — **Add** চাপো
- **Done** চাপো (স্টিকার পেজ বন্ধ)

## ধাপ ৫: Config file ডাউনলোড করো
- আবার **API Keys** section-এ এসে, তোমার নতুন key-এর **Copy config file** বা **Download config file** লিংকে ক্লিক করো
- Download-এ `config` নামের একটা ফাইল পাবে

## ধাপ ৬: ফাইল সেভ করো
- সেটা **Downloads** ফোল্ডারেই রেখো — নাম: `C:\Users\Mahedi\Downloads\config`

---

## শেষে
Chat-এ শুধু লিখো: **"save holo"**

তারপর আমি নিজেই করব:
- `~/.oci\config`-এ copy
- OCI CLI দিয়ে VCN + Internet Gateway চেক
- **Always Free VM (A1 flex, Ubuntu ARM, public IP)** তৈরি
- তোমার app-টা সার্ভারে install + চালু
- সব test করে দেওয়া হবে
