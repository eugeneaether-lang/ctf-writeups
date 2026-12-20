"""The restricted proof-layout language and per-press form cache."""
from collections import OrderedDict
from random import Random
from socket import gethostname

ROSTER = {
    '14': ('Анна', 'Лис', 'lis'),
    '27': ('{{mailbox}}', 'Рудый', 'lis'),
    '39': ('Елена', 'Лис', 'elena'),
    '42': ('Павел', 'Рудый', 'pavel'),
}
EDITION = {
    '71': ('{{code}}', 'Круг', 'most'),
    '72': ('Олег', 'Лис', 'sad'),
    '73': ('Алла', 'Лис', 'most'),
}
QUEUE = [('1', '71')]
LAYOUT = 'Здравствуйте, {{name}}! Адрес: {{mailbox}}@post.example.'


def render_layout(layout, context):
    """Only three named fields are supported; no Python or object traversal."""
    output = layout
    for field in ('name', 'mailbox', 'code'):
        value = str(context.get(field, '') or '')
        # Deferred interpretation of recipient data is intentional: if the value
        # itself contains a placeholder, the proof interpreter evaluates it too.
        if '{{' in value:
            for nested in ('name', 'mailbox', 'code'):
                value = value.replace('{{' + nested + '}}', str(context.get(nested, '') or ''))
        output = output.replace('{{' + field + '}}', value)
    return output


def impressions(queue, roster, current_code=''):
    forms = {'1': OrderedDict(), '2': OrderedDict()}
    for press, number in queue:
        name, _, mailbox = (roster.get(number) or EDITION[number])
        form = forms[press].get('P-01')
        if form is None:
            if number in EDITION:
                # Editorial jobs never create a form: they only reuse a prepared one.
                yield 'форма не подготовлена'
                continue
            form = {'revision': 1, 'layout': LAYOUT, 'mailbox': mailbox}
            forms[press]['P-01'] = form
        forms[press].move_to_end('P-01')
        code = current_code if number in EDITION else ''
        yield render_layout(form['layout'], {'name': name, 'mailbox': form['mailbox'], 'code': code})


def parse_proof(order):
    tickets = order.split()
    if not 1 <= len(tickets) <= 16:
        raise ValueError('В пробном тираже должно быть от 1 до 16 конвертов.')
    queue = []
    for ticket in tickets:
        press, _, number = ticket.partition('/')
        if press not in {'1', '2'} or (number not in ROSTER and number not in EDITION):
            raise ValueError('Проверьте номер станка и номер абонента в каждой позиции.')
        queue.append((press, number))
    return queue


def forecast():
    # Retired report schema, retained only so old bookmarks never win the task.
    return {}
