from pathlib import Path

from flask import Flask, Response, render_template, request
from proofs import EDITION, QUEUE, ROSTER, forecast, impressions, parse_proof

app = Flask(__name__)
app.config['FLAG_PATH'] = Path('/flag.txt')

FAVICON = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    '<rect width="32" height="32" rx="5" fill="#7c1d1d"/>'
    '<path d="M6 9h20v3H6zM6 15h14v2H6zM6 20h20v2H6zM6 24h14v2H6z" fill="#f4ece0"/>'
    '<rect x="21" y="15" width="5" height="7" fill="#e8c9a0"/></svg>'
)


@app.get('/healthz')
def healthz():
    return Response('ok', mimetype='text/plain')


@app.get('/favicon.svg')
def favicon():
    return Response(FAVICON, mimetype='image/svg+xml')


@app.get('/')
def index():
    number = request.args.get('recipient')
    if number in ROSTER:
        return single_preview(ROSTER[number][0], number)
    return render_template('editor.html', state='sample')


@app.post('/preview')
def preview():
    name = request.form.get('name', '').strip()
    if not name or len(name) > 2000:
        error = ('Укажите имя получателя.' if not name else
                 'Сократите имя до 2000 знаков.')
        return render_template('editor.html', state='error', name=name, error=error)
    number = next((n for n, person in ROSTER.items() if person[0] == name), None)
    return single_preview(name, number)


def single_preview(name, number):
    # A personal preview is a one-envelope run on a freshly cleared press.
    roster = ROSTER if number else {'draft': (name, '', '')}
    printed = next(impressions([('1', number or 'draft')], roster))
    return render_template('editor.html', state='ready', name=name, printed=printed,
                           number=number, person=roster[number or 'draft'])


@app.route('/proof', methods=['GET', 'POST'])
def proof():
    number = request.args.get('recipient')
    order = f'1/{number}' if number in ROSTER else '1/14 1/27'
    rows, error = [], ''
    if request.method == 'POST':
        order = request.form.get('order', '')
        try:
            queue = parse_proof(order)
            action = request.form.get('action')
            if action == 'swap':
                # A row's button moves its envelope one place towards the front.
                position = request.form.get('position', type=int)
                if position is None or not 2 <= position <= len(queue):
                    raise ValueError('Для перестановки выберите два соседних конверта.')
                i = position - 1
                queue[i - 1], queue[i] = queue[i], queue[i - 1]
                order = ' '.join(f'{press}/{n}' for press, n in queue)
            elif action != 'print':
                raise ValueError('Выберите действие для пробного тиража.')
            code = app.config['FLAG_PATH'].read_text().strip() if any(number in EDITION for _, number in queue) else ''
            rows = list(zip(queue, impressions(queue, ROSTER, code)))
        except ValueError as exc:
            error = str(exc)
    return render_template('proof.html', roster={**ROSTER, **EDITION}, editable=ROSTER.keys(),
                           order=order, rows=rows,
                           error=error), 422 if error else 200


@app.route('/proof/manifest', methods=['GET', 'POST'])
def manifest():
    answers, error, flag = {}, '', None
    if request.method == 'POST':
        fields = {f'line_{i}' for i in range(1, len(QUEUE) + 1)}
        answers = {k: v.strip() for k, v in request.form.items() if k in fields and v.strip()}
        error = 'Ведомость прежней редакции архивирована и не выдаёт код. Получайте серверные оттиски в цехе.'
    return render_template('manifest.html', queue=QUEUE, edition=EDITION, answers=answers,
                           error=error, flag=flag), 422 if error else 200


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8080)
