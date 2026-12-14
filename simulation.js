const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const angle = document.getElementById('angle');
const out = document.getElementById('out');

document.fonts.load('800 64px "Bricolage Grotesque"');   // canvas text alone doesn't trigger the font download
document.fonts.load('500 30px "Bricolage Grotesque"');

const catJumpImg = new Image();
catJumpImg.src = 'cat_jump.png';

const overImg = new Image();
overImg.src = 'over.png';

const groundImg = new Image();
groundImg.src = 'ground.png';

const catWalkImgs = [];
for (let i = 0; i < 8; i++) {
    const img = new Image();
    img.src = `cat_walk/${i}.png`;
    catWalkImgs.push(img);
}

const volcanoImgs = [];
for (let i = 0; i < 6; i++) {
    const img = new Image();
    img.src = `volcanoes/${i}.png`;
    volcanoImgs.push(img);
}

function drawCorrectImg(img, x,y,w,h){
    if(!img.complete) return;
    ctx.save();
    ctx.translate(x, y+h);
    ctx.scale(1,-1);
    ctx.drawImage(img,0,0,w,h);
    ctx.restore();
}

function clear() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);                  
    ctx.clearRect(0, 0, canvas.width, canvas.height);                  
}

function setCoordinate(){
    const ground_ratio = 0.1; 
    const screen_ratio = canvas.height / Screen.height; 
    ctx.setTransform(screen_ratio, 0, 0, -screen_ratio, 0, (1-ground_ratio) * canvas.height); 
}

function drawGround(){
    const h = 0.1 * Screen.height;   // the strip below y = 0, down to the canvas bottom
    const w = 4 * h;                 // ground.png is 512x128, so keep it 4:1
    for (let x = 0; x < Screen.width; x += w) {
        drawCorrectImg(groundImg, x, -h, w + 0.002, h);   // tiny overlap hides seams between tiles
    }
}

const meow = new Audio('meow.mp3');

class Screen{
    static height = 1.0;
    static width = Screen.height * canvas.width/canvas.height;
}

class Cat{
    static g = 9.81;
    static jump_height = 0.7 * Screen.height;
    static v_jump = Math.sqrt(2 * Cat.g * Cat.jump_height);

    static x = 0.2 * Screen.width;   // the cat never moves sideways

    static height = 0.1;               // drawn height of both pictures
    static width = Cat.height * 1.5;

    constructor(stepPerPose = 3){
        this.y = 0;    
        this.vy = 0;
        this.pose = 0;
        this.iStep = 0;
        this.stepPerPose = stepPerPose;
    }

    get onGround(){
        return this.y <= 0;
    }

    get picture(){
        return this.onGround? catWalkImgs[this.pose] : catJumpImg;
    }

    jump(){
        if(this.onGround){
            this.vy = Cat.v_jump;
            meow.currentTime = 0;
            meow.play();
        }
    }

    step(dt){
        this.vy -= Cat.g * dt;
        this.y += this.vy * dt;
        this.iStep++;

        if (this.iStep % this.stepPerPose == 0){
            this.pose = (this.pose+1) % catWalkImgs.length;
        }
        if(this.onGround) {
            this.y = 0;
            this.vy = 0;
        }
    }

    draw(){
        // both pictures are drawn at exactly the same size, set by the standing cat's proportions
        drawCorrectImg(this.picture, Cat.x, this.y, Cat.width, Cat.height);
    }
}

class Pillar{
    static speed = 0.3 * Cat.v_jump;
    static width = Cat.width;
    static height = 0.5 * Cat.jump_height;

    constructor(x=Screen.width, w = Pillar.width, h = Pillar.height, picture = volcanoImgs[0]){
        this.x = x;   
        this.h = h;
        this.w = w;
        this.picture = picture;             // the only thing that changes: it slides left
    }

    step(dt){
        this.x -= Pillar.speed * dt;
    }

    insideSpanX(){
        return Cat.x + Cat.width >= this.x && this.x + this.w >= Cat.x;
    }

    insideSpanY(cat){
        return this.h >= cat.y; 
    }

    insideScreen(){
        return (0<this.x+this.w) && (this.x<Screen.width)
    }

    hit(cat){
        return this.insideSpanX() && this.insideSpanY(cat);
    }

    draw(){
        if(!this.picture.complete) return;
        drawCorrectImg(this.picture, this.x, 0, this.w, this.h);
    }
}

class Game{
    static catRange = Pillar.speed * 2 * Cat.v_jump / Cat.g;

    constructor(n = 5){
        this.cat = new Cat();
        this.iFrontCat = 0;
        this.pillars = []; 
        this.score = 0;
        this.over = false;
        this.n = n;

        this.begin = true;

        this.iStart = 0;
        this.iLast = this.n - 1;

        let x = Screen.width;
        for(let i = 0; i < n; i++){
            const h = Game.randomHeight();
            x += Game.randomGap();
            const picture = Game.randomPicture();

            this.pillars.push(new Pillar(x, Pillar.width, h, picture));
        }
        this.length = x + Pillar.width;
    }

    static randomGap(){
        return Pillar.width + Game.catRange + 0.3 * Math.random() * Screen.width;
    }

    static randomHeight(){
        return Pillar.height * (0.3 + Math.random());
    }

    static randomPicture(){
        return volcanoImgs[Math.floor(Math.random() * 6)];
    };

    collision(){
        const possibleHit = [];

        for(let k = 0; k <this.n; k++){
            const i = (this.iFrontCat + k)% this.n;
            if(this.pillars[i].insideSpanX()) {
                possibleHit.push(this.pillars[i]);
            }else{
                break;
            }
        }
        
        for(const p of possibleHit){
            if(p.insideSpanY(this.cat)) return true;
        }
        return false;
    }

    recyclePillars(){
        const pStart = this.pillars[this.iStart];
        const pLast = this.pillars[this.iLast];

        if(pStart.x + pStart.w < 0) {

            pStart.h = Game.randomHeight();
            pStart.x = pLast.x + Game.randomGap();
            pStart.picture = Game.randomPicture();

            this.length = pStart.x + pStart.w;

            this.iLast = this.iStart;
            this.iStart = (this.iStart + 1) % this.n;
        }
    }

    step(dt){
        this.begin = false;
        // Update cat
        this.cat.step(dt);
        // Move pillars left
        for(const p of this.pillars) p.step(dt);

        this.recyclePillars();

        // Update Front
        const pillarFront = this.pillars[this.iFrontCat]
        if(Cat.x > (pillarFront.x+pillarFront.w)) {
            this.iFrontCat = (this.iFrontCat + 1) % this.n;
            this.score++;
        }
        if(this.collision()) this.over = true;
    }

    showScore(){
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.font = '600 28px "Bricolage Grotesque", "Avenir Next", sans-serif';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#ffe7b8';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';   // soft shadow instead of an outline
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 3;

        ctx.fillText('Score: '+this.score, 20, 20);

        ctx.restore();
    }

    beginDraw(){
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);          // pixels, y down: text the right way up

        // dim the scene behind the text
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'black';
        ctx.lineJoin = 'round';                                      // rounded outline corners

        // headline: red letters on a thick black outline
        ctx.letterSpacing = '2px';
        ctx.font = '800 64px "Bricolage Grotesque", "Avenir Next", sans-serif';
        ctx.lineWidth = 10;
        ctx.strokeText("WE'RE SO BACK!", centerX, centerY - 40);
        ctx.fillStyle = '#e3151a';
        ctx.fillText("WE'RE SO BACK!", centerX, centerY - 40);

        // instruction
        ctx.letterSpacing = '1px';
        ctx.font = '600 30px "Bricolage Grotesque", "Avenir Next", sans-serif';
        ctx.lineWidth = 7;
        ctx.strokeText('Press space to jump!', centerX, centerY + 30);
        ctx.fillStyle = '#ff6b5e';
        ctx.fillText('Press space to jump!', centerX, centerY + 30);

        ctx.restore();
    }

    endDraw(){    
        ctx.save()

        // Background
  
        if (overImg.complete) {
            ctx.drawImage(overImg, 0, 0, canvas.width, canvas.height);
        }else{
            ctx.fillStyle = '#160606';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        const centerX = canvas.width/2;
        const centerY = canvas.height/2;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'black';
        ctx.lineJoin = 'round';                                      // rounded outline corners

        // It's over.  red letters on a thick black outline
        ctx.letterSpacing = '2px';
        ctx.font = '800 92px "Bricolage Grotesque", "Avenir Next", sans-serif';
        ctx.lineWidth = 12;
        ctx.strokeText('IT\'S OVER.', centerX, centerY - 45);
        ctx.fillStyle = '#e3151a';
        ctx.fillText('IT\'S OVER.', centerX, centerY - 45);

        // Score
        ctx.letterSpacing = '6px';                                   // wide tracking for the small line
        ctx.font = '600 30px "Bricolage Grotesque", "Avenir Next", sans-serif';
        ctx.lineWidth = 7;
        ctx.strokeText('FINAL SCORE  ' + this.score, centerX, centerY + 50);
        ctx.fillStyle = '#ff6b5e';
        ctx.fillText('FINAL SCORE  ' + this.score, centerX, centerY + 50);

        ctx.restore();
    }

    draw(){
        clear();
        if(this.begin) this.beginDraw();

        if(!this.over){
            setCoordinate();
            drawGround();      
            for(const p of this.pillars) {
                if(p.insideScreen()) p.draw();
            }

            this.cat.draw();
            this.showScore();
        }
        else{
            this.endDraw();
        }
    }
}

let game = new Game();
let paused = true;

window.addEventListener('keydown',(e)=>{
    if (e.code === 'Space'){
        e.preventDefault();
        if (!e.repeat && !game.over && !paused) game.cat.jump();
    }
})

const playButton = document.getElementById('play');

function toggleEvent(){
    if(!game.over){
        paused = !paused;
        playButton.textContent = paused ? '\u25B6\uFE0E' : '\u23F8\uFE0E';
        playButton.classList.toggle('running',!paused);
    }
}

function restartEvent(){
    if(game.over){
        paused = true;
        game = new Game();
        playButton.textContent =  '\u25B6\uFE0E';
        playButton.classList.remove('over');

    }
}

function overEvent(){
    paused = true;
    playButton.textContent = '\u21BB';
    playButton.classList.remove('running');
    playButton.classList.add('over');
}

playButton.addEventListener('click', toggleEvent);
playButton.addEventListener('click', restartEvent);
let prev = null;
function frame(now){
    if (prev == null) prev = now;
    const dt = Math.min((now-prev)/1000, 0.05);
    prev = now;

    if(!paused && !game.over) game.step(dt); 
    if (game.over) overEvent();

    game.draw();

    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);