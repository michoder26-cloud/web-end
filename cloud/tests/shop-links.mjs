// node --experimental-strip-types tests/shop-links.mjs
import assert from 'node:assert/strict'
import { shopLinks, shopOrigin, splitPage } from '../src/split-page.ts'

const slugs = ['home', 'about', 'Contact-Us', 'shop']
const page = `<html><head><link rel="stylesheet" href="/site.css"></head><body>
<header><a href="/">Home</a><a href="/about">About</a><a href='/Contact-Us?x=1#form'>Contact</a><a href="/shop/">Shop</a></header>
<main><a href="/cart">Cart</a><a href="/media/12.jpg">Photo</a><a href="/templates/a.jpg">T</a><a href="//cdn.example.com/x">CDN</a><a href="https://example.com/about">Out</a><a href="/home#top">Top</a><a href="/?q=1">Q</a><a data-href="/about">no</a><img src="/about"></main>
<script>location.href = "/about"; var a = '<a href="/about">'</script>
<footer><a href="/about#team">Team</a></footer></body></html>`
const out = shopLinks(page, slugs)
assert.equal(shopOrigin, 'https://tktf-shop.invalid')
assert.match(out, /<a href="https:\/\/tktf-shop\.invalid\/">Home<\/a>/)
assert.match(out, /<a href="https:\/\/tktf-shop\.invalid\/pages\/about">About<\/a>/)
assert.match(out, /<a href='https:\/\/tktf-shop\.invalid\/pages\/contact-us\?x=1#form'>Contact<\/a>/)
assert.match(out, /<a href="https:\/\/tktf-shop\.invalid\/pages\/shop">Shop<\/a>/)
assert.match(out, /<a href="https:\/\/tktf-shop\.invalid\/#top">Top<\/a>/)
assert.match(out, /<a href="https:\/\/tktf-shop\.invalid\/\?q=1">Q<\/a>/)
assert.match(out, /<a href="https:\/\/tktf-shop\.invalid\/pages\/about#team">Team<\/a>/)
// Other addresses stay as they are.
for (const kept of ['href="/site.css"', 'href="/cart"', 'href="/media/12.jpg"', 'href="/templates/a.jpg"', 'href="//cdn.example.com/x"', 'href="https://example.com/about"', 'data-href="/about"', 'src="/about"']) assert.ok(out.includes(kept), kept)
// Scripts are left alone.
assert.match(out, /<script>location\.href = "\/about"; var a = '<a href="\/about">'<\/script>/)
// The parts cut from a rewritten page keep the shop's links.
const cut = splitPage(out)
assert.match(cut.header, /tktf-shop\.invalid\/pages\/about"/)
assert.match(cut.footer, /tktf-shop\.invalid\/pages\/about#team/)
console.log('shop links: ok')
