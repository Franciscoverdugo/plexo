/* Aviso de privacidad y términos en inglés. Si cambia legal.cjs, este texto cambia también. */
const FECHA = 'December 26, 2026';
const escribe = (c, esc) => (c.correo ? `Write to <a href="mailto:${esc(c.correo)}">${esc(c.correo)}</a> or use` : 'Use') + ' the <a href="/#/comentarios">feedback page</a>; it also works without an account. If you want a reply, tell us how to reach you.';
const P = {
  privacidad: ['Privacy notice', (c, esc) => `
<p class="lead">What we store, what for, and how to delete it.</p>
<h2>Who is responsible for your data</h2><p>${esc(c.responsable || 'Plexo Electronics')}, at plexoconsulting.com. ${escribe(c, esc)}</p>
<h2>What we store</h2><ul>
<li><b>Your account:</b> name and email. If you sign in with Google, Google gives us your name, your email and an identifier; never your password. If you use a password, we store a fingerprint of it that cannot be read back.</li>
<li><b>What you create:</b> boards, photos, files, measurements, messages and projects.</li>
<li><b>Recognizing parts:</b> if you leave it on, what is printed on each part you identify in a project and which part it is, without your photos, measurements, notes or customer. If you search for a component with a photo and leave saving checked, we keep that crop. You can turn it off in each project or when searching, and it is deleted with your account. If you report that the search failed and say which part it was, we save the marking, the part, its package and the link to its datasheet; once approved it helps everyone, without your name. We also count the part numbers people search for that we don't have, without storing who searched.</li>
<li><b>Use of the site:</b> which screens and steps you use and which errors happen, without what you type, search or measure. It is deleted after 180 days.</li>
<li><b>Visits:</b> counted with a fingerprint that changes every day. We do not store your IP address in that count.</li>
<li><b>Server logs:</b> like almost any site, the server records the IP address and the requested page for a few days, to find errors and abuse.</li>
<li><b>Feedback:</b> what you write to us and, if you leave it, how to contact you.</li></ul>
<h2>What for</h2><p>To give you your account, show what you publish, keep your work, look after security and fix the site. We do not sell your data or use it for advertising.</p>
<h2>What others see</h2><p>What you publish is shown with your name, even to people without an account. Only you and whoever runs the site can see your email. Your projects are private unless you share them with your shop; private boards are visible to your shop. Whoever runs the server can access the files when needed to maintain it or handle a report. Files are not encrypted: do not upload a company's confidential material.</p>
<h2>Who it is shared with</h2><ul><li><b>Hostinger</b> hosts the server and its backups.</li><li><b>Google</b> takes part in the sign-in screen: its button loads from Google.</li><li>An authority, if the law requires it.</li></ul><p>These services may store data outside your country.</p>
<h2>Cookies</h2><p>We use only the necessary ones: one keeps you signed in for up to 14 days and another, lasting a few minutes, protects signing in with Google. Google may set its own on the sign-in screen. Your browser also stores your preferences, the last things you viewed and, if you lose your connection, the measurements and notes waiting to be sent.</p>
<h2>How long, and how to delete it</h2><p>We keep your account while you use it. In <a href="/#/taller">My shop</a> you can delete your account and, if the shop is yours, download your data. Deleting it removes your name, your email, your projects, notes and private boards. What you already published stays, without your name, because other people rely on that data. If you belong to a shop with more people, the shop's boards stay with them. Backups may keep deleted data until they are replaced.</p>
<h2>Your rights</h2><p>You can ask for access to, correction or deletion of your data, or object to its use. ${escribe(c, esc)} If you are not satisfied, you can go to your country's data protection authority.</p>
<h2>Minors</h2><p>The site is for adults. If you know that a minor created an account, let us know and we will delete it.</p>
<h2>Changes</h2><p>If something important changes, we will announce it on the site before it applies.</p>`],
  terminos: ['Terms of use', (c, esc) => `
<p class="lead">The rules for using Plexo Electronics. You accept them when you create an account.</p>
<h2>What it is</h2><p>A free tool to view electronic boards, measure them and share measurements. It is in testing: it may change, fail or stop being available. Keep your own copy of anything you cannot afford to lose.</p>
<h2>Measure with care</h2><p>Measurements are references made by other people, not manufacturer specifications, and they may be wrong. Confirm them before repairing. Working on equipment connected to mains power, power supplies or batteries can cause injury or death: do it only if you have the right training and equipment.</p>
<h2>Your account</h2><p>You must be of legal age. You are responsible for what is done with your account. Do not create accounts to inflate votes or to get around a block.</p>
<h2>What you publish</h2><ul>
<li>It is still yours. You allow us to store it, show it and adapt its size or format so the site can work.</li>
<li>The measurements and component data you publish are open under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">ODbL 1.0</a> license: anyone can use them if they give credit and share alike.</li>
<li>Photos and files by others keep the license shown next to each one.</li>
<li>Publish only what you made or have permission to share.</li></ul>
<h2>What is not allowed</h2><ul>
<li>Schematics, files or photos that are leaked, confidential or belong to your employer, without permission.</li>
<li>Deliberately false data, advertising, insults or harassment.</li>
<li>Instructions for stealing devices, bypassing anti-theft locks or causing harm.</li>
<li>Attacking or overloading the site, or getting into other people's accounts and data. If you find a security hole, tell us before you publish it.</li></ul>
<h2>If something is yours and should not be here</h2><p>Tell us what it is, where it is, why it belongs to you, and how to reach you. We review it and, if appropriate, take it down. ${escribe(c, esc)}</p>
<h2>Moderation</h2><p>We can remove content, and pause or block accounts that break these rules. If you think it was a mistake, write to us.</p>
<h2>Liability</h2><p>The site is offered as is, without warranties. As far as the law allows, we are not liable for damage to equipment, loss of data or decisions made with the published information.</p>
<h2>Trademarks</h2><p>Manufacturers' names and trademarks belong to their owners. They are used to identify the boards; we have no relationship with them.</p>
<h2>Changes</h2><p>If something important changes, we will announce it on the site. See also the <a href="/privacy">privacy notice</a>.</p>`]
};
module.exports = { P, FECHA };
